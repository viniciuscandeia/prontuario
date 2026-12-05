// Code split por rota. O Shell baixa todas logo depois de abrir, para trocar de tela sem espera.
export const telas = {
  Painel: () => import('./Painel'),
  Pacientes: () => import('./Pacientes'),
  Ficha: () => import('./Ficha'),
  FormPaciente: () => import('./FormPaciente'),
  Evolucoes: () => import('./Evolucoes'),
  RegistrarEvolucao: () => import('./RegistrarEvolucao'),
  Agenda: () => import('./Agenda'),
  Agendar: () => import('./Agendar'),
  Avaliacoes: () => import('./Avaliacoes'),
  Aplicar: () => import('./Aplicar'),
  Plano: () => import('./Plano'),
  Convidar: () => import('./Convidar'),
}
export const precarregarTelas = () => Object.values(telas).forEach((t) => void t())
