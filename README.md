# Luz na Palavra — Novo Testamento

Plataforma de leitura do Novo Testamento com explicações dos versículos que costumam gerar dúvida: parábolas, ensinos de Jesus, passagens difíceis e pontos de doutrina. As explicações seguem a interpretação evangélica de linha batista.

## Como usar

- **Navegar:** toque no nome do livro, no alto, para escolher livro e capítulo. Use as setas no fim da página, as setas do teclado ou deslize para os lados no celular.
- **Explicações:** a seta dourada ao lado de um versículo abre a explicação, com o significado, a aplicação para a vida, um exemplo quando ajuda e links para aprofundar.
- **Buscar:** a lupa busca no texto ou nas explicações. A busca ignora acentos e aceita referências como `Jo 3.16`, `mateus 5:39` ou `1co 13`.
- **Parábolas e ensinos:** o ícone da lâmpada lista todas as explicações por categoria.
- **Meus versículos:** toque em um versículo para marcar com cor, copiar ou copiar o link. As marcações ficam salvas no aparelho.
- **Aparência:** temas claro, sépia e noite; tamanho da letra; mostrar ou esconder números, títulos e notas de rodapé.
- **Instalar no celular:** no navegador, use "Adicionar à tela inicial". Depois de aberta uma vez, a plataforma funciona sem internet.

## Traduções

O site abre com a **Bíblia Livre (BLIVRE)**, de uso livre:

> Bíblia Livre (BLIVRE), Copyright © Diego Santos, Mario Sérgio e Marco Teles — Licença Creative Commons Atribuição 4.0 Brasil. Reprodução permitida desde que devidamente mencionados fonte e autores.

O texto foi obtido do projeto [open-bibles](https://github.com/seven1m/open-bibles) (arquivo `por-blivre.usfx.xml`).

A **NVI** tem direitos autorais da Biblica, Inc. e **não faz parte deste repositório**. Quem tem uma cópia pode gerar o arquivo `nvi-nt.json` a partir do próprio PDF (ver `ferramentas/parse_nvi.py`) e importá-lo em *Aparência e tradução → Importar minha NVI*. O texto fica salvo apenas no navegador daquele aparelho e nunca é enviado ao site. O `.gitignore` impede que o arquivo seja enviado por engano.

## Sobre as explicações

As explicações foram escritas com auxílio de IA, a partir de comentaristas e fontes evangélicas reconhecidas. Cada uma traz links para conferir, incluindo artigos do GotQuestions em português e os comentários clássicos de cada versículo (John Gill, que era batista; Matthew Henry; Albert Barnes). Onde evangélicos discordam (por exemplo, milênio, dons espirituais, predestinação), as principais visões são apresentadas, indicando a posição batista mais comum. Para decisões importantes de fé, converse também com o seu pastor.

## Estrutura

```
index.html, assets/        a plataforma (HTML, CSS e JavaScript, sem dependências)
data/blivre-nt.json        texto da Bíblia Livre
data/notas/*.json          explicações já processadas, uma por livro
explicacoes/*.txt          fonte das explicações (fácil de editar)
ferramentas/               scripts para regenerar os dados
sw.js, manifest.webmanifest   funcionamento offline e instalação
```

### Editar ou acrescentar explicações

Cada arquivo em `explicacoes/` usa este formato:

```
@ 5.39 | Título da explicação | ensino, dificil
S: o que o texto significa (cada linha nova vira um parágrafo)
A: aplicação para a vida
E: exemplo (opcional)
F: Nome da fonte | https://endereco
```

Categorias: `parabola`, `ensino`, `dificil`, `doutrina`, `profecia`, `contexto`. Referências entre colchetes duplos, como `[[Lc 6.29]]`, viram links. Depois de editar, rode:

```
python3 ferramentas/build_notes.py explicacoes data/notas
```
