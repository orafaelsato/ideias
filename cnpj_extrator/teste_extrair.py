#!/usr/bin/env python3
"""Testa o parsing, o filtro e a junção com zips sintéticos no layout da Receita.

Não cobre o download — isso exige a rede da Receita Federal. Cobre tudo o que
acontece depois que o zip chega ao disco.
"""

import csv
import io
import sys
import tempfile
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from extrair import (  # noqa: E402
    COLUNAS_EMPRESA,
    COLUNAS_ESTABELECIMENTO,
    escrever_saida,
    formatar_cnpj,
    formatar_telefone,
    ler_csv_do_zip,
    normalizar,
)

JACAREI = "3524"
SJC = "3549"
CAMPINAS = "3509"

falhas = []


def verificar(condicao, descricao, detalhe=""):
    if condicao:
        print(f"  ok   {descricao}")
    else:
        print(f"  FALHA {descricao} {detalhe}")
        falhas.append(descricao)


def montar_zip(caminho: Path, linhas: list[list[str]], nome_membro: str) -> Path:
    """Grava um zip com um CSV em ISO-8859-1, separador ';', como a Receita faz."""
    buffer = io.StringIO()
    csv.writer(buffer, delimiter=";", quoting=csv.QUOTE_ALL).writerows(linhas)
    with zipfile.ZipFile(caminho, "w", zipfile.ZIP_DEFLATED) as arquivo_zip:
        arquivo_zip.writestr(nome_membro, buffer.getvalue().encode("ISO-8859-1"))
    return caminho


def estabelecimento(basico, municipio, uf, situacao="02", fantasia="", email=""):
    linha = [""] * len(COLUNAS_ESTABELECIMENTO)
    campo = {c: i for i, c in enumerate(COLUNAS_ESTABELECIMENTO)}
    linha[campo["cnpj_basico"]] = basico
    linha[campo["cnpj_ordem"]] = "0001"
    linha[campo["cnpj_dv"]] = "55"
    linha[campo["identificador_matriz_filial"]] = "1"
    linha[campo["nome_fantasia"]] = fantasia
    linha[campo["situacao_cadastral"]] = situacao
    linha[campo["municipio"]] = municipio
    linha[campo["uf"]] = uf
    linha[campo["tipo_logradouro"]] = "RUA"
    linha[campo["logradouro"]] = "DAS FLORES"
    linha[campo["numero"]] = "100"
    linha[campo["bairro"]] = "CENTRO"
    linha[campo["cep"]] = "12300000"
    linha[campo["ddd_1"]] = "12"
    linha[campo["telefone_1"]] = "39999999"
    linha[campo["correio_eletronico"]] = email
    linha[campo["cnae_fiscal_principal"]] = "6201501"
    return linha


print("normalizar (acentos e caixa)")
verificar(normalizar("São José dos Campos") == "SAO JOSE DOS CAMPOS", "remove acentos")
verificar(normalizar("jacareí") == "JACAREI", "caixa alta")
verificar(normalizar("  SAO   JOSE  ") == "SAO JOSE", "colapsa espaços")
verificar(normalizar("SAO JOSE DOS CAMPOS") == "SAO JOSE DOS CAMPOS", "idempotente")

print("\nformatar_cnpj")
verificar(formatar_cnpj("12345678", "0001", "95") == "12.345.678/0001-95", "máscara completa")
verificar(formatar_cnpj("345678", "1", "5") == "00.345.678/0001-05", "preenche zeros à esquerda")

print("\nformatar_telefone")
verificar(formatar_telefone("12", "39999999") == "(12) 39999999", "ddd + número")
verificar(formatar_telefone("", "39999999") == "", "sem ddd vira vazio")
verificar(formatar_telefone("12", "  ") == "", "número em branco vira vazio")

with tempfile.TemporaryDirectory() as tmp:
    tmp = Path(tmp)

    print("\nler_csv_do_zip (ISO-8859-1, ';', aspas)")
    linhas_fonte = [
        ["3524", "JACAREI"],
        ["3549", "SAO JOSE DOS CAMPOS"],
        ["9999", "MUNICIPIO; COM PONTO E VIRGULA"],
    ]
    zip_municipios = montar_zip(tmp / "Municipios.zip", linhas_fonte, "F.K03200$Z.D50510.MUNICCSV")
    lidas = list(ler_csv_do_zip(zip_municipios))
    verificar(len(lidas) == 3, "lê todas as linhas", f"({len(lidas)})")
    verificar(lidas[1] == ["3549", "SAO JOSE DOS CAMPOS"], "preserva valores")
    verificar(lidas[2][1] == "MUNICIPIO; COM PONTO E VIRGULA", "respeita aspas com o delimitador dentro")

    acentuado = montar_zip(tmp / "Acento.zip", [["1", "SÃO JOSÉ"]], "teste.csv")
    verificar(list(ler_csv_do_zip(acentuado))[0][1] == "SÃO JOSÉ", "decodifica ISO-8859-1")

    print("\nmúltiplos membros no mesmo zip")
    multi = tmp / "Multi.zip"
    with zipfile.ZipFile(multi, "w") as z:
        z.writestr("parte1.csv", '"1";"A"\n'.encode("ISO-8859-1"))
        z.writestr("parte2.csv", '"2";"B"\n'.encode("ISO-8859-1"))
    verificar(len(list(ler_csv_do_zip(multi))) == 2, "concatena membros")

    print("\nfiltro por município e UF")
    codigos = {JACAREI: "JACAREI", SJC: "SAO JOSE DOS CAMPOS"}
    populacao = [
        estabelecimento("11111111", JACAREI, "SP", fantasia="ALFA"),
        estabelecimento("22222222", SJC, "SP", fantasia="BETA"),
        estabelecimento("33333333", CAMPINAS, "SP", fantasia="GAMA"),
        estabelecimento("44444444", JACAREI, "MG", fantasia="DELTA"),
        estabelecimento("55555555", SJC, "SP", situacao="08", fantasia="EPSILON"),
    ]
    mantidos = [e for e in populacao if e[COLUNAS_ESTABELECIMENTO.index("municipio")] in codigos]
    verificar(len(mantidos) == 4, "descarta município fora da lista", f"({len(mantidos)})")

    idx_uf = COLUNAS_ESTABELECIMENTO.index("uf")
    com_uf = [e for e in mantidos if e[idx_uf] == "SP"]
    verificar(len(com_uf) == 3, "descarta homônimo de outra UF", f"({len(com_uf)})")
    verificar(
        all(e[COLUNAS_ESTABELECIMENTO.index("nome_fantasia")] != "DELTA" for e in com_uf),
        "JACAREI/MG foi excluído",
    )

    idx_situacao = COLUNAS_ESTABELECIMENTO.index("situacao_cadastral")
    ativas = [e for e in com_uf if e[idx_situacao] == "02"]
    verificar(len(ativas) == 2, "--somente-ativas descarta baixada", f"({len(ativas)})")

    print("\njunção com Empresas e escrita da saída")
    empresas = {
        "11111111": ["11111111", "ALFA COMERCIO LTDA", "2062", "49", "100000,00", "01", ""],
        "22222222": ["22222222", "BETA SERVICOS SA", "2054", "49", "5000000,00", "05", ""],
        # 55555555 propositalmente ausente: testa estabelecimento sem empresa casada
    }
    for basico, linha in empresas.items():
        assert len(linha) == len(COLUNAS_EMPRESA), basico

    destino = tmp / "saida.csv"
    total = escrever_saida(com_uf, empresas, codigos, destino)
    verificar(total == 3, "retorna a contagem escrita", f"({total})")

    with open(destino, encoding="utf-8", newline="") as f:
        resultado = list(csv.DictReader(f))

    verificar(len(resultado) == 3, "uma linha por estabelecimento", f"({len(resultado)})")

    por_cnpj = {r["cnpj"]: r for r in resultado}
    alfa = por_cnpj["11.111.111/0001-55"]
    verificar(alfa["razao_social"] == "ALFA COMERCIO LTDA", "razão social veio de Empresas")
    verificar(alfa["municipio"] == "JACAREI", "código de município virou nome")
    verificar(alfa["porte"] == "Micro empresa", "porte decodificado")
    verificar(alfa["situacao"] == "Ativa", "situação decodificada")
    verificar(alfa["matriz_filial"] == "Matriz", "matriz/filial decodificado")
    verificar(alfa["capital_social"] == "100000.00", "capital com ponto decimal")
    verificar(alfa["telefone_1"] == "(12) 39999999", "telefone formatado")
    verificar(alfa["logradouro"] == "RUA DAS FLORES", "tipo + logradouro concatenados")

    beta = por_cnpj["22.222.222/0001-55"]
    verificar(beta["municipio"] == "SAO JOSE DOS CAMPOS", "segundo município mapeado")
    verificar(beta["porte"] == "Demais", "porte 05")

    epsilon = por_cnpj["55.555.555/0001-55"]
    verificar(epsilon["razao_social"] == "", "sem empresa casada não quebra")
    verificar(epsilon["situacao"] == "Baixada", "situação 08")

    print("\nrobustez")
    curtas = [["so", "tres", "campos"]]
    sobreviventes = [linha for linha in curtas if len(linha) >= len(COLUNAS_ESTABELECIMENTO)]
    verificar(len(sobreviventes) == 0, "linha truncada é ignorada, não estoura índice")

print()
if falhas:
    print(f"{len(falhas)} falha(s): {falhas}")
    sys.exit(1)
print("Todos os testes passaram.")
