
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "acompanhamento": {
                  Row: {
                    "atualizado_em": string,"clinica_id": string,"concluido_em": string | null,"criado_em": string,"descricao": string | null,"id": string,"instrumento_codigo": string | null,"paciente_id": string,"previsto_para": string,"terapeuta_id": string,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"clinica_id"?: string,"concluido_em"?: string | null,"criado_em"?: string,"descricao"?: string | null,"id"?: string,"instrumento_codigo"?: string | null,"paciente_id": string,"previsto_para": string,"terapeuta_id"?: string,"tipo": string
                  }
                  Update: {
                    "atualizado_em"?: string,"clinica_id"?: string,"concluido_em"?: string | null,"criado_em"?: string,"descricao"?: string | null,"id"?: string,"instrumento_codigo"?: string | null,"paciente_id"?: string,"previsto_para"?: string,"terapeuta_id"?: string,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_acompanhamento_instrumento"
      columns: ["instrumento_codigo"]
isOneToOne: false
      referencedRelation: "instrumento"
      referencedColumns: ["codigo"]
    },{
      foreignKeyName: "fk_acompanhamento_paciente"
      columns: ["clinica_id","terapeuta_id","paciente_id"]
isOneToOne: false
      referencedRelation: "paciente"
      referencedColumns: ["clinica_id","terapeuta_id","id"]
    }
                  ]
                },"aplicacao": {
                  Row: {
                    "clinica_id": string,"criado_em": string,"data": string,"foto_path": string | null,"id": string,"instrumento_codigo": string,"item9": number | null,"paciente_id": string,"pontuacao": number,"retifica_id": string | null,"terapeuta_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinica_id"?: string,"criado_em"?: string,"data"?: string,"foto_path"?: string | null,"id"?: string,"instrumento_codigo": string,"item9"?: number | null,"paciente_id": string,"pontuacao": number,"retifica_id"?: string | null,"terapeuta_id"?: string
                  }
                  Update: {
                    "clinica_id"?: string,"criado_em"?: string,"data"?: string,"foto_path"?: string | null,"id"?: string,"instrumento_codigo"?: string,"item9"?: number | null,"paciente_id"?: string,"pontuacao"?: number,"retifica_id"?: string | null,"terapeuta_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_aplicacao_instrumento"
      columns: ["instrumento_codigo"]
isOneToOne: false
      referencedRelation: "instrumento"
      referencedColumns: ["codigo"]
    },{
      foreignKeyName: "fk_aplicacao_paciente"
      columns: ["clinica_id","terapeuta_id","paciente_id"]
isOneToOne: false
      referencedRelation: "paciente"
      referencedColumns: ["clinica_id","terapeuta_id","id"]
    },{
      foreignKeyName: "fk_aplicacao_retifica"
      columns: ["clinica_id","terapeuta_id","paciente_id","instrumento_codigo","retifica_id"]
isOneToOne: false
      referencedRelation: "aplicacao"
      referencedColumns: ["clinica_id","terapeuta_id","paciente_id","instrumento_codigo","id"]
    }
                  ]
                },"aplicacao_dominio": {
                  Row: {
                    "aplicacao_id": string,"clinica_id": string,"contagem": number,"dominio": number,"terapeuta_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aplicacao_id": string,"clinica_id"?: string,"contagem": number,"dominio": number,"terapeuta_id"?: string
                  }
                  Update: {
                    "aplicacao_id"?: string,"clinica_id"?: string,"contagem"?: number,"dominio"?: number,"terapeuta_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_aplicacao_dominio_aplicacao"
      columns: ["clinica_id","terapeuta_id","aplicacao_id"]
isOneToOne: false
      referencedRelation: "aplicacao"
      referencedColumns: ["clinica_id","terapeuta_id","id"]
    }
                  ]
                },"clinica": {
                  Row: {
                    "atualizado_em": string,"criado_em": string,"id": string,"nome": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"criado_em"?: string,"id"?: string,"nome": string
                  }
                  Update: {
                    "atualizado_em"?: string,"criado_em"?: string,"id"?: string,"nome"?: string
                  }
                  Relationships: [
                    
                  ]
                },"consentimento": {
                  Row: {
                    "canal": string,"clinica_id": string,"concedido_em": string,"finalidade": string,"id": string,"paciente_id": string,"responsavel_id": string,"revogado_em": string | null,"terapeuta_id": string,"versao_texto": string
                  }
                  ComputedFields: never
                  Insert: {
                    "canal": string,"clinica_id"?: string,"concedido_em"?: string,"finalidade": string,"id"?: string,"paciente_id": string,"responsavel_id": string,"revogado_em"?: string | null,"terapeuta_id"?: string,"versao_texto": string
                  }
                  Update: {
                    "canal"?: string,"clinica_id"?: string,"concedido_em"?: string,"finalidade"?: string,"id"?: string,"paciente_id"?: string,"responsavel_id"?: string,"revogado_em"?: string | null,"terapeuta_id"?: string,"versao_texto"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_consentimento_paciente"
      columns: ["clinica_id","terapeuta_id","paciente_id"]
isOneToOne: false
      referencedRelation: "paciente"
      referencedColumns: ["clinica_id","terapeuta_id","id"]
    },{
      foreignKeyName: "fk_consentimento_responsavel"
      columns: ["clinica_id","terapeuta_id","paciente_id","responsavel_id"]
isOneToOne: false
      referencedRelation: "responsavel"
      referencedColumns: ["clinica_id","terapeuta_id","paciente_id","id"]
    }
                  ]
                },"convite": {
                  Row: {
                    "clinica_id": string,"criado_em": string,"criado_por": string | null,"email": string,"expira_em": string,"id": string,"papel": string,"usado_em": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "clinica_id"?: string,"criado_em"?: string,"criado_por"?: string | null,"email": string,"expira_em"?: string,"id"?: string,"papel"?: string,"usado_em"?: string | null
                  }
                  Update: {
                    "clinica_id"?: string,"criado_em"?: string,"criado_por"?: string | null,"email"?: string,"expira_em"?: string,"id"?: string,"papel"?: string,"usado_em"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_convite_clinica"
      columns: ["clinica_id"]
isOneToOne: false
      referencedRelation: "clinica"
      referencedColumns: ["id"]
    }
                  ]
                },"evolucao": {
                  Row: {
                    "atualizado_em": string,"clinica_id": string,"combinados": string | null,"criado_em": string,"data": string,"duracao_min": number,"humor": number | null,"id": string,"intervencoes": string | null,"paciente_id": string,"retifica_id": string | null,"risco": number,"sessao_id": string | null,"temas": string,"terapeuta_id": string,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"clinica_id"?: string,"combinados"?: string | null,"criado_em"?: string,"data"?: string,"duracao_min"?: number,"humor"?: number | null,"id"?: string,"intervencoes"?: string | null,"paciente_id": string,"retifica_id"?: string | null,"risco": number,"sessao_id"?: string | null,"temas": string,"terapeuta_id"?: string,"tipo"?: string
                  }
                  Update: {
                    "atualizado_em"?: string,"clinica_id"?: string,"combinados"?: string | null,"criado_em"?: string,"data"?: string,"duracao_min"?: number,"humor"?: number | null,"id"?: string,"intervencoes"?: string | null,"paciente_id"?: string,"retifica_id"?: string | null,"risco"?: number,"sessao_id"?: string | null,"temas"?: string,"terapeuta_id"?: string,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_evolucao_paciente"
      columns: ["clinica_id","terapeuta_id","paciente_id"]
isOneToOne: false
      referencedRelation: "paciente"
      referencedColumns: ["clinica_id","terapeuta_id","id"]
    },{
      foreignKeyName: "fk_evolucao_retifica"
      columns: ["clinica_id","terapeuta_id","paciente_id","retifica_id"]
isOneToOne: false
      referencedRelation: "evolucao"
      referencedColumns: ["clinica_id","terapeuta_id","paciente_id","id"]
    },{
      foreignKeyName: "fk_evolucao_sessao"
      columns: ["clinica_id","terapeuta_id","paciente_id","sessao_id"]
isOneToOne: false
      referencedRelation: "sessao"
      referencedColumns: ["clinica_id","terapeuta_id","paciente_id","id"]
    }
                  ]
                },"evolucao_objetivo": {
                  Row: {
                    "clinica_id": string,"evolucao_id": string,"objetivo_id": string,"terapeuta_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clinica_id"?: string,"evolucao_id": string,"objetivo_id": string,"terapeuta_id"?: string
                  }
                  Update: {
                    "clinica_id"?: string,"evolucao_id"?: string,"objetivo_id"?: string,"terapeuta_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_evolucao_objetivo_evolucao"
      columns: ["clinica_id","terapeuta_id","evolucao_id"]
isOneToOne: false
      referencedRelation: "evolucao"
      referencedColumns: ["clinica_id","terapeuta_id","id"]
    },{
      foreignKeyName: "fk_evolucao_objetivo_objetivo"
      columns: ["clinica_id","terapeuta_id","objetivo_id"]
isOneToOne: false
      referencedRelation: "objetivo"
      referencedColumns: ["clinica_id","terapeuta_id","id"]
    }
                  ]
                },"instrumento": {
                  Row: {
                    "codigo": string,"corte": number | null,"dominios": NonNullable<Json>,"faixas": NonNullable<Json>,"idade_max": number | null,"idade_min": number | null,"maior_melhor": boolean,"maximo": number,"nome": string,"ticks": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "codigo": string,"corte"?: number | null,"dominios"?: NonNullable<Json>,"faixas"?: NonNullable<Json>,"idade_max"?: number | null,"idade_min"?: number | null,"maior_melhor"?: boolean,"maximo": number,"nome": string,"ticks": NonNullable<Json>
                  }
                  Update: {
                    "codigo"?: string,"corte"?: number | null,"dominios"?: NonNullable<Json>,"faixas"?: NonNullable<Json>,"idade_max"?: number | null,"idade_min"?: number | null,"maior_melhor"?: boolean,"maximo"?: number,"nome"?: string,"ticks"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"membro": {
                  Row: {
                    "ativo": boolean,"atualizado_em": string,"clinica_id": string,"criado_em": string,"nome_exibicao": string,"papel": string,"registro_crp": string | null,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ativo"?: boolean,"atualizado_em"?: string,"clinica_id": string,"criado_em"?: string,"nome_exibicao": string,"papel": string,"registro_crp"?: string | null,"usuario_id": string
                  }
                  Update: {
                    "ativo"?: boolean,"atualizado_em"?: string,"clinica_id"?: string,"criado_em"?: string,"nome_exibicao"?: string,"papel"?: string,"registro_crp"?: string | null,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_membro_clinica"
      columns: ["clinica_id"]
isOneToOne: false
      referencedRelation: "clinica"
      referencedColumns: ["id"]
    }
                  ]
                },"objetivo": {
                  Row: {
                    "alcancado_em": string | null,"atualizado_em": string,"clinica_id": string,"criado_em": string,"desde": string,"id": string,"paciente_id": string,"status": string,"terapeuta_id": string,"texto": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alcancado_em"?: string | null,"atualizado_em"?: string,"clinica_id"?: string,"criado_em"?: string,"desde"?: string,"id"?: string,"paciente_id": string,"status"?: string,"terapeuta_id"?: string,"texto": string
                  }
                  Update: {
                    "alcancado_em"?: string | null,"atualizado_em"?: string,"clinica_id"?: string,"criado_em"?: string,"desde"?: string,"id"?: string,"paciente_id"?: string,"status"?: string,"terapeuta_id"?: string,"texto"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_objetivo_paciente"
      columns: ["clinica_id","terapeuta_id","paciente_id"]
isOneToOne: false
      referencedRelation: "paciente"
      referencedColumns: ["clinica_id","terapeuta_id","id"]
    }
                  ]
                },"paciente": {
                  Row: {
                    "atualizado_em": string,"clinica_id": string,"criado_em": string,"escola": string | null,"id": string,"inicio": string,"nascimento": string | null,"nome": string,"pausa_ate": string | null,"queixa": string,"situacao": string,"situacao_nota": string | null,"terapeuta_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"clinica_id"?: string,"criado_em"?: string,"escola"?: string | null,"id"?: string,"inicio"?: string,"nascimento"?: string | null,"nome": string,"pausa_ate"?: string | null,"queixa": string,"situacao"?: string,"situacao_nota"?: string | null,"terapeuta_id"?: string
                  }
                  Update: {
                    "atualizado_em"?: string,"clinica_id"?: string,"criado_em"?: string,"escola"?: string | null,"id"?: string,"inicio"?: string,"nascimento"?: string | null,"nome"?: string,"pausa_ate"?: string | null,"queixa"?: string,"situacao"?: string,"situacao_nota"?: string | null,"terapeuta_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_paciente_membro"
      columns: ["clinica_id","terapeuta_id"]
isOneToOne: false
      referencedRelation: "membro"
      referencedColumns: ["clinica_id","usuario_id"]
    }
                  ]
                },"rascunho_evolucao": {
                  Row: {
                    "atualizado_em": string,"clinica_id": string,"conteudo": NonNullable<Json>,"paciente_id": string,"usuario_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"clinica_id"?: string,"conteudo": NonNullable<Json>,"paciente_id": string,"usuario_id"?: string
                  }
                  Update: {
                    "atualizado_em"?: string,"clinica_id"?: string,"conteudo"?: NonNullable<Json>,"paciente_id"?: string,"usuario_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_rascunho_evolucao_paciente"
      columns: ["clinica_id","usuario_id","paciente_id"]
isOneToOne: false
      referencedRelation: "paciente"
      referencedColumns: ["clinica_id","terapeuta_id","id"]
    }
                  ]
                },"responsavel": {
                  Row: {
                    "atualizado_em": string,"clinica_id": string,"criado_em": string,"id": string,"nome": string,"paciente_id": string,"parentesco": string,"principal": boolean,"telefone": string | null,"terapeuta_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"clinica_id"?: string,"criado_em"?: string,"id"?: string,"nome": string,"paciente_id": string,"parentesco": string,"principal"?: boolean,"telefone"?: string | null,"terapeuta_id"?: string
                  }
                  Update: {
                    "atualizado_em"?: string,"clinica_id"?: string,"criado_em"?: string,"id"?: string,"nome"?: string,"paciente_id"?: string,"parentesco"?: string,"principal"?: boolean,"telefone"?: string | null,"terapeuta_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_responsavel_paciente"
      columns: ["clinica_id","terapeuta_id","paciente_id"]
isOneToOne: false
      referencedRelation: "paciente"
      referencedColumns: ["clinica_id","terapeuta_id","id"]
    }
                  ]
                },"sessao": {
                  Row: {
                    "atualizado_em": string,"clinica_id": string,"criado_em": string,"data": string,"duracao_min": number,"fuso": string,"id": string,"inicio": string,"nota": string | null,"paciente_id": string,"periodo": unknown,"status": string,"terapeuta_id": string,"tipo": string
                  }
                  ComputedFields: never
                  Insert: {
                    "atualizado_em"?: string,"clinica_id"?: string,"criado_em"?: string,"data": string,"duracao_min"?: number,"fuso"?: string,"id"?: string,"inicio": string,"nota"?: string | null,"paciente_id": string,"periodo"?: unknown,"status"?: string,"terapeuta_id"?: string,"tipo"?: string
                  }
                  Update: {
                    "atualizado_em"?: string,"clinica_id"?: string,"criado_em"?: string,"data"?: string,"duracao_min"?: number,"fuso"?: string,"id"?: string,"inicio"?: string,"nota"?: string | null,"paciente_id"?: string,"periodo"?: unknown,"status"?: string,"terapeuta_id"?: string,"tipo"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fk_sessao_paciente"
      columns: ["clinica_id","terapeuta_id","paciente_id"]
isOneToOne: false
      referencedRelation: "paciente"
      referencedColumns: ["clinica_id","terapeuta_id","id"]
    }
                  ]
                }
          }
          Views: {
            "frequencia_semanal": {
                  Row: {
                    "nao_informadas": number | null,"paciente_id": string,"percentual": number | null,"presentes": number | null,"previstas": number | null,"semana": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"sessao_pendente": {
                  Row: {
                    "data": string,"fim": string | null,"id": string,"inicio": string,"nota": string | null,"paciente_id": string,"paciente_nome": string,"tipo": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "agendar_sessoes":
{ Args: { "p_data": string,"p_duracao_min"?: number,"p_inicio": string,"p_nota"?: string,"p_paciente_id": string,"p_quantidade"?: number,"p_frequencia"?: string,"p_tipo"?: string }; Returns: string[]
                           },
"apagar_paciente":
{ Args: { "p_paciente_id": string }; Returns: undefined
                           },
"criar_paciente":
{ Args: { "p_consent_canal": string,"p_consent_foto"?: boolean,"p_consent_versao": string,"p_escola": string,"p_nascimento": string,"p_nome": string,"p_queixa": string,"p_resp_nome": string,"p_resp_parentesco": string,"p_resp_telefone": string }; Returns: string
                           },
"registrar_aplicacao":
{ Args: { "p_data": string,"p_dominios"?: (number)[],"p_foto_path"?: string,"p_instrumento_codigo": string,"p_item9"?: number,"p_paciente_id": string,"p_pontuacao"?: number,"p_retifica_id"?: string }; Returns: string
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
