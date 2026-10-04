# Prompts

## Humanizador

Três versões do mesmo conjunto de regras, para colar na memória, nas instruções
personalizadas ou no system prompt de outra IA. Todas são autossuficientes: não
dependem de arquivo, plugin ou skill instalada do outro lado.

| Arquivo | Tamanho | Onde cabe |
|---|---|---|
| `humanizador-completo.md` | 22,6 mil caracteres | Project instructions do Claude, system prompt de LLM local, Gem do Gemini, arquivo de contexto de agente |
| `humanizador-curto.md` | 5,4 mil caracteres | System prompt da maioria das ferramentas, campo de regras de IDE |
| `humanizador-minimo.md` | 1.485 caracteres no corpo | Instruções personalizadas do ChatGPT, que limitam 1500 por campo |

Copie o que vem depois da linha `---` de cada arquivo. O que está antes é
explicação para você, não faz parte do prompt.

As listas de palavras aparecem em inglês e em português porque os marcadores são
específicos de cada idioma. A versão completa traz as duas; as curtas trazem só
as de português. Se a IA de destino trabalha em inglês, troque as listas pelas
do arquivo completo.

Origem das regras: "Signs of AI writing", da Wikipédia, mantido pelo WikiProject
AI Cleanup, mais revisões de texto gerado por IA.
