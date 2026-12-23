# EAD IRMEN

Painel de produção de treinamentos EAD ligado à Trilha TDV.

## Acesso e funções

Use o login Firebase já cadastrado. No Kanban, o ADM pode definir a função de produção das contas ativas em **Acessos da equipe**. As funções de instrutor e designer veem somente cartões atribuídos a seus respectivos usuários. Gerentes e ADMs veem a produção completa e podem atribuir responsáveis e aprovar ou devolver entregas.

## Fluxo

A fazer → Storyboard em produção → Aprovação do storyboard → Design em produção → Aprovação final → Finalizado.

O instrutor inicia o storyboard, salva o link HTTPS e envia para aprovação. O gerente ou ADM atribui o designer e aprova, ou devolve com uma justificativa. O designer salva o link do treinamento e envia para aprovação final. As movimentações ficam no histórico do cartão. A seleção de trabalho é lembrada neste navegador.

## Dados

Os cartões são vinculados aos registros da coleção de habilidades existente. A visão geral inclui habilidades visíveis da trilha. Novas atribuições e mudanças de etapa são registradas em `productionCards`. O estado anterior de conclusão só é aproveitado quando o registro anterior contém revisão aprovada e finalização concluída. Os registros antigos e as contas são preservados.

O ambiente de preview usa o prefixo `preview_` nas coleções de habilidades e cartões. Os perfis de login permanecem na coleção `usuarios`.

## Configuração

A aplicação usa Firebase Authentication e Firebase Admin no servidor. A variável `FIREBASE_SERVICE_ACCOUNT` deve conter o JSON da conta de serviço. O projeto deve ser implantado na Vercel com as funções da pasta `api`.
