# ideias

## Interface Caixa (`Interface_Caixa_79.html`)

Painel de carteira PJ/PF em arquivo HTML único. Abre com duplo clique, sem
instalação, sem servidor e sem CDN. Lê e grava a própria planilha `.xlsx` da
carteira.

### Por que arquivo único

A escolha de formato foi guiada pela restrição do ambiente, não pela
conveniência de desenvolvimento:

O arquivo não busca nenhum script externo. O leitor e o gravador de `.xlsx`
são próprios (`parseXlsx`, `zipBuild`, `inflateRaw`, `deflateRaw`, `crc32`) e
o pdf.js usado na Calculadora de Faturamento está embutido em `text/plain`
dentro do próprio HTML. Em rede corporativa com bloqueio de CDN isso é a
diferença entre abrir e não abrir.

Os dados da carteira não saem da máquina. A gravação usa a File System Access
API direto no `.xlsx` que o gerente escolheu, sem upload e sem banco. O painel
também monitora alterações feitas por outro usuário no mesmo arquivo em rede.

Há um caminho de degradação previsto para sandbox: quando `localStorage`
lança `SecurityError` (caso do preview do SharePoint sem `allow-same-origin`),
`SAFE_STORAGE` cai para memória e a página ainda renderiza.

### Requisitos

Chrome ou Edge para o autosave e o monitoramento do arquivo. Em navegadores
sem File System Access API o painel ainda abre e exporta, mas sem gravação
automática na planilha de origem.

### Dependência externa

O botão "CNAE + Endereço + Sócios" consulta `brasilapi.com.br`. É a única
chamada de rede do painel e é opcional: se a rede bloquear, as demais funções
continuam. Os botões de SIRIC, Relacionamento CAIXA e Painel SIGA apenas
abrem a URL interna e copiam o CNPJ, sem trocar dados.

### Relatório de Resultados (v7.1)

Botão "📈 Relatório" na barra superior, disponível depois de conectar a
planilha. Consolida em uma página:

1. Trabalho registrado no período, lido do histórico de uso do próprio painel
   e traduzido para linguagem de gestão, agrupado por Atendimento, Negócio,
   Crédito, Base e Gestão.
2. Qualidade da base, com o percentual de clientes que já têm CNAE, endereço,
   telefone, e-mail, situação cadastral, sócios, rating, faturamento,
   observação e follow-up.
3. Retrato da carteira na data de emissão: clientes, saldo, faturamento,
   volume de crédito, CROT, produtos contratados, penetração, clientes sem
   nenhum produto e clientes com restrição.
4. Metas e progresso, do quadro já preenchido no painel.
5. Resumo executivo em texto corrido, gerado a partir dos números acima.

Saídas: copiar com formatação para o corpo do e-mail, baixar em `.html` ou
imprimir em PDF com layout próprio de impressão.

O histórico de atividade fica no navegador (até 5.000 registros) e entra no
backup de preferências em JSON. Limpar os dados do navegador zera esse
histórico, então vale salvar o backup antes de trocar de máquina.
