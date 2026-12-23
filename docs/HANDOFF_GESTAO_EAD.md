# Passagem de contexto — Software de gestão EAD IRMEN

## Escopo
Este documento registra o software de gestão para continuidade em outro chat. O desenvolvimento dos quatro agentes especialistas deve continuar separadamente.

## Projeto
- Produção: https://eadirmen.vercel.app/
- Repositório: https://github.com/vinisalves76-glitch/eadirmen
- Hospedagem Vercel, autenticação Firebase e dados Firestore.
- Usuários centrais Vinícius (instrutor), Lucas (designer instrucional), gerente e ADM.

## Estado atual
- Login com card à esquerda no desktop e centralizado em telas pequenas, conforme layout anterior.
- Kanban com etapas A fazer, Storyboard em produção, Aprovação do storyboard, Design em produção, Aprovação final e Finalizado.
- Instrutor e designer veem seus cartões. Gerente e ADM veem a visão geral, atribuem responsáveis e aprovam ou devolvem com motivo.
- Seleção do cartão de trabalho fica no navegador. Links HTTPS, histórico e datas de entrega são registrados nos cartões.
- Visão geral, planejamento semanal, habilidades, Trilha TDV, equipe, análise da produção e usuários disponíveis conforme perfil.
- Frotas foram retiradas da aplicação. Registros históricos do banco não foram apagados.
- O painel chamado Agente ADM calcula indicadores e pendências por regras. Ele não executa os agentes especialistas de conteúdo.

## Código
- `index.html`: login, navegação e gerenciamento de usuários.
- `production-board.js`: Kanban e consulta da trilha.
- `management.js`: visão geral, planejamento, equipe, habilidades e análise.
- `api/production-board.js`: autenticação, autorização, leitura e transições dos cartões, atribuições, planejamento e funções de produção.
- `api/ead-data.js`: operações administrativas legadas e importação curricular.
- `api/admin-users.js`: administração de contas.
- `tests/production-board.test.cjs`: testes com Firebase simulado. Executar com `node tests/production-board.test.cjs`.

## Dados e cuidados
- Habilidades existentes em `skills`; cartões e histórico em `productionCards`; contas em `usuarios`.
- Preview usa prefixo `preview_` para coleções de habilidades e cartões.
- Cartões virtuais da trilha são materializados quando há alterações. Responsáveis antigos são aproveitados quando o nome corresponde de forma única a um instrutor ativo.
- Não excluir dados, arquivos do Drive, contas ou e-mails. Não publicar treinamentos sem aprovação.
- A configuração do servidor depende de `FIREBASE_SERVICE_ACCOUNT`. Nunca colocar credenciais no repositório.
- A implantação foi marcada READY na Vercel. Testes de fluxo e permissões foram feitos com banco simulado. A validação com logins reais e dados de produção ainda cabe à equipe.

## Próximas verificações do software
1. Entrar como ADM e configurar as funções de produção em Equipe → Acessos da equipe.
2. Atribuir instrutor e designer aos cartões existentes e conferir os painéis individuais.
3. Testar envio, devolução e aprovação com contas reais em um cartão autorizado.
4. Conferir prazos e vínculos de materiais antes de liberar qualquer treinamento.
5. Avaliar futuramente a integração dos agentes com o software. O fluxo atual não executa agentes automaticamente.

## Contexto dos agentes de conteúdo
Continuar em outro chat a partir dos quatro especialistas existentes de IRMEN.
- Curadoria EAD IRMEN — pesquisa e fontes técnicas.
- Design Instrucional EAD IRMEN — objetivos, sequência e aprendizagem.
- Desenvolvimento EAD IRMEN — storyboard, locução e orientação visual.
- Revisão EAD IRMEN — precisão, segurança e qualidade pedagógica.

O instrutor fornece tema, público, nível, duração e materiais de apoio conforme necessário. Perguntar quando faltarem informações essenciais. Consultar efetivamente o Drive e priorizar manuais SANY e procedimentos IRMEN. Usar o padrão visual corporativo. O storyboard precisa permitir que Lucas desenvolva a experiência sem conhecimento prévio de mecânica. Aprovação do instrutor e revisão da equipe precedem publicação. Não inventar especificações técnicas.
