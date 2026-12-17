# NutriOS · sistema para nutricionistas

App React + TypeScript + Tailwind + Recharts + Lucide, publicado em `/nutri/` do mesmo Worker.
Os dados ficam no `localStorage` do navegador (chave `nutrios:state`), com pacientes e base TACO de demonstração.

    cd nutri
    npm install
    npm run dev      # desenvolvimento em http://localhost:5173/nutri/
    npm run build    # gera ../public/nutri (é isso que vai para o ar)

Estrutura:
- `src/types.ts` modelo de dados; `src/store/` estado global, persistência e rotas (hash)
- `src/data/` base de alimentos (TACO) e dados de demonstração
- `src/lib/` cálculos (energia, macros, substituições, compartilhamento)
- `src/pages/patient/tabs.ts` registro das abas do prontuário: módulos novos entram aqui
