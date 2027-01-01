# Hora da Pesca

App que mostra as condições de pesca nas praias e costões da Grande Florianópolis: onda, vento, maré, lua, nota por horário e diário de pesca.

É um site estático, sem instalação. Os dados vêm da [Open-Meteo](https://open-meteo.com/).

- `calc.js`: praias, nota, maré e lua
- `app.js`, `index.html`, `style.css`: telas
- `sw.js`: abre sem internet
- `testes/`: `node --test testes/calc.test.js` e `node testes/ui.js PASTA_DAS_IMAGENS` (precisa do Playwright)

Fotos de fundo da Ponte Hercílio Luz, do Pexels, de uso gratuito: [celular](https://www.pexels.com/photo/the-hercilio-luz-bridge-during-sunrise-5260392/) e [tela grande](https://www.pexels.com/photo/aerial-view-of-a-suspension-bridge-in-the-city-of-floripa-brazil-6676186/).
