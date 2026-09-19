# Extrator de CNPJs — Jacareí e São José dos Campos

Extrai empresas de municípios específicos dos Dados Abertos de CNPJ da Receita Federal,
sem precisar carregar a base nacional inteira.

## Por que não usar um ETL pronto

Os ETLs existentes carregam as ~60 milhões de empresas do Brasil todo num banco
relacional. Para dois municípios isso significa dezenas de GB em disco e horas de
processamento para depois descartar 99,9% das linhas. Nenhum dos quatro projetos
auditados oferece filtro por município.

Este script inverte a ordem: baixa um arquivo por vez, filtra em streaming e apaga
antes de baixar o próximo. Pico de disco ~1,5 GB.

## Auditoria dos projetos avaliados

Quatro candidatos foram clonados e lidos antes desta decisão.

| Projeto | Último commit | Risco encontrado | Fonte de download |
|---|---|---|---|
| [caiopizzol/cnpj-data-pipeline](https://github.com/caiopizzol/cnpj-data-pipeline) | 2026-09-08 | Nenhum | Só domínios oficiais |
| [rictom/cnpj-mysql](https://github.com/rictom/cnpj-mysql) | 2026-03-11 | Nenhum | Só domínios oficiais |
| [msantosjader/rfb-cnpj-etl](https://github.com/msantosjader/rfb-cnpj-etl) | 2025-08-27 | Nenhum | Só domínios oficiais |
| [libercapital/dados_publicos_cnpj_receita_federal](https://github.com/libercapital/dados_publicos_cnpj_receita_federal) | 2024-11-28 | Nenhum | Só domínios oficiais |

O que foi verificado em cada um: ausência de `eval`, `exec`, `os.system`,
`subprocess(shell=True)`, `pickle.load` e `__import__`; todos os endereços de rede
embutidos no código; e a lista de dependências.

Nenhum dos quatro contém código malicioso. Todos baixam exclusivamente de
`arquivos.receitafederal.gov.br`. A única chamada a `subprocess` em todo o conjunto
está em `caiopizzol/main.py:154`, e é um hook opcional que só executa o comando que
o próprio usuário configurar em `POST_FILE_COMMAND` — passado como lista, sem shell,
portanto sem injeção.

`caiopizzol/cnpj-data-pipeline` é o mais sólido dos quatro: 11 dias de idade, suíte
de testes com piso de cobertura em 94%, tipagem verificada com pyright, tratamento
de download travado e retomada de arquivo parcial. É a recomendação **se você quiser
a base nacional inteira**. O layout de colunas e o dialeto CSV usados aqui foram
conferidos contra a implementação dele.

`libercapital` tem quase dois anos e é anterior à migração dos arquivos da Receita
para o repositório WebDAV — provavelmente não baixa mais nada.

## Uso

```bash
pip install requests
python extrair.py
```

Padrão: Jacareí e São José dos Campos, UF SP, todas as situações cadastrais.

```bash
python extrair.py --somente-ativas
python extrair.py --municipio CAMPINAS --municipio "SAO PAULO"
python extrair.py --uf MG --municipio "BELO HORIZONTE"
python extrair.py --saida ./resultado --temp /mnt/disco-grande/temp
```

Saída: `resultado/empresas_AAAA-MM.csv`, em UTF-8, com CNPJ formatado, razão social,
nome fantasia, situação e porte já decodificados de código para texto, endereço,
telefones e e-mail.

## Como funciona

1. `PROPFIND` no WebDAV da Receita para achar a extração mais recente (`AAAA-MM`).
2. Baixa `Municipios.zip` e resolve o código interno de cada município pedido.
   Os códigos da Receita **não são os do IBGE**, por isso vêm da própria tabela.
3. Para cada parte de `Estabelecimentos`: baixa, filtra por código de município
   (e por UF, para não pegar homônimo de outro estado), acumula, apaga o zip.
4. Para cada parte de `Empresas`: baixa e guarda só os CNPJs já selecionados,
   trazendo razão social, capital social e porte. Apaga o zip.
5. Junta os dois e escreve o CSV.

## Testes

```bash
python teste_extrair.py
```

30 verificações sobre zips sintéticos montados no layout real da Receita
(ISO-8859-1, separador `;`, campos entre aspas): normalização de acentos, máscara de
CNPJ, leitura de zip com múltiplos membros, delimitador dentro de campo entre aspas,
filtro por município e UF, exclusão de homônimo em outra UF, junção com Empresas,
decodificação dos códigos e linha truncada sem estourar índice.

**O download não é coberto pelos testes** — depende da rede da Receita Federal.
O que roda depois que o zip chega ao disco está coberto.

## Fonte dos dados

<https://arquivos.receitafederal.gov.br/dados/cnpj/dados_abertos_cnpj/> — atualização
mensal. Dados públicos, mas os registros incluem informação de pessoas físicas
(sócios, e-mails, telefones): o uso está sujeito à LGPD.
