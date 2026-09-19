#!/usr/bin/env python3
"""Extrai empresas de municípios específicos dos Dados Abertos de CNPJ da Receita Federal.

Em vez de carregar as ~60 milhões de empresas do país inteiro num banco, este script
baixa um arquivo por vez, filtra as linhas dos municípios pedidos e apaga o arquivo
antes de passar ao próximo. O pico de disco fica em ~1,5 GB em vez de dezenas de GB.

Fonte: https://arquivos.receitafederal.gov.br/dados/cnpj/dados_abertos_cnpj/
Atualização mensal. Os arquivos são servidos por WebDAV (Nextcloud).

Uso:
    python extrair.py                      # Jacareí e São José dos Campos
    python extrair.py --municipio CAMPINAS --municipio "SAO PAULO"
    python extrair.py --saida ./resultado  # diretório de saída
"""

from __future__ import annotations

import argparse
import csv
import io
import logging
import shutil
import sys
import unicodedata
import zipfile
from pathlib import Path
from xml.etree import ElementTree

import requests

BASE_URL = "https://arquivos.receitafederal.gov.br/public.php/webdav"
SHARE_TOKEN = "YggdBLfdninEJX9"

MUNICIPIOS_PADRAO = ["JACAREI", "SAO JOSE DOS CAMPOS"]

# Layout dos CSVs da Receita: ISO-8859-1, separador ';', campos entre aspas.
ENCODING = "ISO-8859-1"
DELIMITER = ";"

COLUNAS_ESTABELECIMENTO = [
    "cnpj_basico", "cnpj_ordem", "cnpj_dv", "identificador_matriz_filial",
    "nome_fantasia", "situacao_cadastral", "data_situacao_cadastral",
    "motivo_situacao_cadastral", "nome_cidade_exterior", "pais",
    "data_inicio_atividade", "cnae_fiscal_principal", "cnae_fiscal_secundaria",
    "tipo_logradouro", "logradouro", "numero", "complemento", "bairro", "cep",
    "uf", "municipio", "ddd_1", "telefone_1", "ddd_2", "telefone_2", "ddd_fax",
    "fax", "correio_eletronico", "situacao_especial", "data_situacao_especial",
]
COLUNAS_EMPRESA = [
    "cnpj_basico", "razao_social", "natureza_juridica",
    "qualificacao_responsavel", "capital_social", "porte",
    "ente_federativo_responsavel",
]
COLUNAS_MUNICIPIO = ["codigo", "descricao"]

IDX_MUNICIPIO = COLUNAS_ESTABELECIMENTO.index("municipio")
IDX_UF = COLUNAS_ESTABELECIMENTO.index("uf")
IDX_CNPJ_BASICO = COLUNAS_ESTABELECIMENTO.index("cnpj_basico")

SITUACAO_CADASTRAL = {
    "01": "Nula", "02": "Ativa", "03": "Suspensa",
    "04": "Inapta", "08": "Baixada",
}
MATRIZ_FILIAL = {"1": "Matriz", "2": "Filial"}
PORTE = {
    "00": "Não informado", "01": "Micro empresa",
    "03": "Empresa de pequeno porte", "05": "Demais",
}

log = logging.getLogger("cnpj")


def normalizar(texto: str) -> str:
    """Remove acentos e padroniza caixa/espaços para comparar nomes de município.

    A Receita grava os nomes sem acento e em caixa alta, mas nem sempre de forma
    consistente entre extrações; normalizar os dois lados evita falso negativo.
    """
    sem_acento = unicodedata.normalize("NFKD", texto)
    sem_acento = "".join(c for c in sem_acento if not unicodedata.combining(c))
    return " ".join(sem_acento.upper().split())


def formatar_cnpj(basico: str, ordem: str, dv: str) -> str:
    inteiro = f"{basico.zfill(8)}{ordem.zfill(4)}{dv.zfill(2)}"
    return f"{inteiro[:2]}.{inteiro[2:5]}.{inteiro[5:8]}/{inteiro[8:12]}-{inteiro[12:]}"


def formatar_telefone(ddd: str, numero: str) -> str:
    ddd, numero = ddd.strip(), numero.strip()
    return f"({ddd}) {numero}" if ddd and numero else ""


class ReceitaWebDAV:
    """Cliente mínimo do WebDAV da Receita: lista diretórios e baixa arquivos."""

    def __init__(self, base_url: str = BASE_URL, token: str = SHARE_TOKEN):
        self.base_url = base_url.rstrip("/")
        self.sessao = requests.Session()
        self.sessao.auth = (token, "")

    def _propfind(self, caminho: str = "") -> list[str]:
        url = f"{self.base_url}/{caminho}".rstrip("/") + "/"
        resposta = self.sessao.request(
            "PROPFIND", url, headers={"Depth": "1"}, timeout=(30, 300)
        )
        resposta.raise_for_status()
        raiz = ElementTree.fromstring(resposta.content)
        nomes = []
        for href in raiz.iter("{DAV:}href"):
            if not href.text:
                continue
            nome = href.text.rstrip("/").rsplit("/", 1)[-1]
            if nome and nome not in caminho:
                nomes.append(requests.utils.unquote(nome))
        return nomes

    def diretorio_mais_recente(self) -> str:
        """Os diretórios têm nome AAAA-MM, então a ordem alfabética é cronológica."""
        candidatos = [n for n in self._propfind() if n[:4].isdigit()]
        if not candidatos:
            raise RuntimeError("Nenhum diretório de extração encontrado no servidor.")
        return sorted(candidatos)[-1]

    def listar_arquivos(self, diretorio: str) -> list[str]:
        return [n for n in self._propfind(diretorio) if n.lower().endswith(".zip")]

    def baixar(self, diretorio: str, arquivo: str, destino: Path) -> Path:
        url = f"{self.base_url}/{diretorio}/{arquivo}"
        parcial = destino.with_suffix(destino.suffix + ".part")
        with self.sessao.get(url, stream=True, timeout=(30, 300)) as resposta:
            resposta.raise_for_status()
            total = int(resposta.headers.get("Content-Length", 0))
            baixado = 0
            with open(parcial, "wb") as saida:
                for bloco in resposta.iter_content(chunk_size=1024 * 1024):
                    saida.write(bloco)
                    baixado += len(bloco)
                    if total:
                        pct = 100 * baixado / total
                        print(f"\r  {arquivo}: {pct:5.1f}%", end="", file=sys.stderr)
        print("", file=sys.stderr)
        parcial.rename(destino)
        return destino


def ler_csv_do_zip(caminho_zip: Path):
    """Itera as linhas de todos os CSVs dentro do zip, sem extrair para disco."""
    with zipfile.ZipFile(caminho_zip) as arquivo_zip:
        for membro in arquivo_zip.namelist():
            with arquivo_zip.open(membro) as bruto:
                texto = io.TextIOWrapper(bruto, encoding=ENCODING, newline="")
                yield from csv.reader(texto, delimiter=DELIMITER)


def resolver_codigos_municipio(
    cliente: ReceitaWebDAV, diretorio: str, arquivos: list[str],
    alvos: list[str], temp: Path,
) -> dict[str, str]:
    """Descobre o código interno da Receita para cada município pedido.

    Os códigos não são os do IBGE, então precisam vir da própria tabela Municipios.
    """
    nome_zip = next((a for a in arquivos if a.lower().startswith("municipios")), None)
    if nome_zip is None:
        raise RuntimeError("Arquivo Municipios não encontrado na extração.")

    caminho = cliente.baixar(diretorio, nome_zip, temp / nome_zip)
    alvos_normalizados = {normalizar(a) for a in alvos}
    codigos: dict[str, str] = {}
    try:
        for linha in ler_csv_do_zip(caminho):
            if len(linha) < len(COLUNAS_MUNICIPIO):
                continue
            codigo, descricao = linha[0].strip(), linha[1].strip()
            if normalizar(descricao) in alvos_normalizados:
                codigos[codigo] = descricao
    finally:
        caminho.unlink(missing_ok=True)

    encontrados = {normalizar(d) for d in codigos.values()}
    faltando = alvos_normalizados - encontrados
    if faltando:
        raise RuntimeError(
            f"Municípios não encontrados na tabela da Receita: {sorted(faltando)}. "
            "Confira a grafia (a Receita usa nomes sem acento, em caixa alta)."
        )
    return codigos


def filtrar_estabelecimentos(
    cliente: ReceitaWebDAV, diretorio: str, arquivos: list[str],
    codigos: dict[str, str], temp: Path, uf: str | None,
) -> list[list[str]]:
    """Baixa cada parte de Estabelecimentos, filtra e descarta antes da próxima."""
    partes = sorted(a for a in arquivos if a.lower().startswith("estabelecimentos"))
    if not partes:
        raise RuntimeError("Arquivos de Estabelecimentos não encontrados.")

    selecionados: list[list[str]] = []
    for indice, nome_zip in enumerate(partes, 1):
        log.info("Estabelecimentos %d/%d: %s", indice, len(partes), nome_zip)
        caminho = cliente.baixar(diretorio, nome_zip, temp / nome_zip)
        try:
            for linha in ler_csv_do_zip(caminho):
                if len(linha) < len(COLUNAS_ESTABELECIMENTO):
                    continue
                if linha[IDX_MUNICIPIO].strip() not in codigos:
                    continue
                if uf and linha[IDX_UF].strip().upper() != uf:
                    continue
                selecionados.append(linha)
        finally:
            caminho.unlink(missing_ok=True)
        log.info("  acumulado: %d estabelecimentos", len(selecionados))
    return selecionados


def carregar_empresas(
    cliente: ReceitaWebDAV, diretorio: str, arquivos: list[str],
    cnpjs_basicos: set[str], temp: Path,
) -> dict[str, list[str]]:
    """Traz razão social, capital e porte apenas dos CNPJs já selecionados."""
    partes = sorted(a for a in arquivos if a.lower().startswith("empresas"))
    empresas: dict[str, list[str]] = {}
    for indice, nome_zip in enumerate(partes, 1):
        log.info("Empresas %d/%d: %s", indice, len(partes), nome_zip)
        caminho = cliente.baixar(diretorio, nome_zip, temp / nome_zip)
        try:
            for linha in ler_csv_do_zip(caminho):
                if len(linha) < len(COLUNAS_EMPRESA):
                    continue
                basico = linha[0].strip()
                if basico in cnpjs_basicos:
                    empresas[basico] = linha
        finally:
            caminho.unlink(missing_ok=True)
        log.info("  casadas: %d de %d", len(empresas), len(cnpjs_basicos))
    return empresas


def escrever_saida(
    estabelecimentos: list[list[str]], empresas: dict[str, list[str]],
    codigos: dict[str, str], destino: Path,
) -> int:
    cabecalho = [
        "cnpj", "razao_social", "nome_fantasia", "matriz_filial", "situacao",
        "data_situacao", "data_inicio_atividade", "cnae_principal",
        "cnae_secundaria", "porte", "capital_social", "natureza_juridica",
        "logradouro", "numero", "complemento", "bairro", "cep", "municipio",
        "uf", "telefone_1", "telefone_2", "email",
    ]
    with open(destino, "w", encoding="utf-8", newline="") as saida:
        escritor = csv.writer(saida)
        escritor.writerow(cabecalho)
        for linha in estabelecimentos:
            registro = dict(zip(COLUNAS_ESTABELECIMENTO, linha))
            empresa = empresas.get(registro["cnpj_basico"], [])
            dados_empresa = dict(zip(COLUNAS_EMPRESA, empresa)) if empresa else {}
            escritor.writerow([
                formatar_cnpj(
                    registro["cnpj_basico"], registro["cnpj_ordem"], registro["cnpj_dv"]
                ),
                dados_empresa.get("razao_social", ""),
                registro["nome_fantasia"],
                MATRIZ_FILIAL.get(
                    registro["identificador_matriz_filial"].strip(),
                    registro["identificador_matriz_filial"],
                ),
                SITUACAO_CADASTRAL.get(
                    registro["situacao_cadastral"].strip(), registro["situacao_cadastral"]
                ),
                registro["data_situacao_cadastral"],
                registro["data_inicio_atividade"],
                registro["cnae_fiscal_principal"],
                registro["cnae_fiscal_secundaria"],
                PORTE.get(dados_empresa.get("porte", "").strip(), dados_empresa.get("porte", "")),
                dados_empresa.get("capital_social", "").replace(",", "."),
                dados_empresa.get("natureza_juridica", ""),
                f"{registro['tipo_logradouro']} {registro['logradouro']}".strip(),
                registro["numero"],
                registro["complemento"],
                registro["bairro"],
                registro["cep"],
                codigos.get(registro["municipio"].strip(), registro["municipio"]),
                registro["uf"],
                formatar_telefone(registro["ddd_1"], registro["telefone_1"]),
                formatar_telefone(registro["ddd_2"], registro["telefone_2"]),
                registro["correio_eletronico"],
            ])
    return len(estabelecimentos)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--municipio", action="append", dest="municipios",
        help="Nome do município (repetível). Padrão: Jacareí e São José dos Campos.",
    )
    parser.add_argument("--uf", default="SP", help="Filtro extra de UF. Padrão: SP.")
    parser.add_argument("--saida", type=Path, default=Path("./resultado"))
    parser.add_argument("--temp", type=Path, default=Path("./temp"))
    parser.add_argument(
        "--somente-ativas", action="store_true",
        help="Mantém apenas estabelecimentos com situação cadastral Ativa.",
    )
    args = parser.parse_args()

    logging.basicConfig(level=logging.INFO, format="%(message)s")
    municipios = args.municipios or MUNICIPIOS_PADRAO
    args.saida.mkdir(parents=True, exist_ok=True)
    args.temp.mkdir(parents=True, exist_ok=True)

    cliente = ReceitaWebDAV()
    try:
        diretorio = cliente.diretorio_mais_recente()
        log.info("Extração mais recente: %s", diretorio)
        arquivos = cliente.listar_arquivos(diretorio)

        codigos = resolver_codigos_municipio(
            cliente, diretorio, arquivos, municipios, args.temp
        )
        log.info("Códigos: %s", ", ".join(f"{d}={c}" for c, d in codigos.items()))

        estabelecimentos = filtrar_estabelecimentos(
            cliente, diretorio, arquivos, codigos, args.temp, args.uf.upper()
        )
        if args.somente_ativas:
            antes = len(estabelecimentos)
            estabelecimentos = [
                e for e in estabelecimentos
                if e[COLUNAS_ESTABELECIMENTO.index("situacao_cadastral")].strip() == "02"
            ]
            log.info("Somente ativas: %d de %d", len(estabelecimentos), antes)

        basicos = {e[IDX_CNPJ_BASICO].strip() for e in estabelecimentos}
        empresas = carregar_empresas(cliente, diretorio, arquivos, basicos, args.temp)

        destino = args.saida / f"empresas_{diretorio}.csv"
        total = escrever_saida(estabelecimentos, empresas, codigos, destino)
        log.info("Pronto: %d linhas em %s", total, destino)
    finally:
        shutil.rmtree(args.temp, ignore_errors=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
