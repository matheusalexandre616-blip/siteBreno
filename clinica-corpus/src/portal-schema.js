// Corpus Connect · estrutura do banco (SQLite dentro do Durable Object PortalDB)
// Autenticação (users, sessions, auth_tokens) fica separada dos dados cadastrais e clínicos.
// Integridade referencial ligada (PRAGMA foreign_keys) e índices para as consultas do sistema.

export const SCHEMA = `
CREATE TABLE IF NOT EXISTS access_roles(
  role TEXT PRIMARY KEY CHECK(role IN ('patient','professional','admin')),
  description TEXT NOT NULL,
  permissions TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS users(
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL REFERENCES access_roles(role),
  email TEXT UNIQUE,
  password_hash TEXT,
  status TEXT NOT NULL CHECK(status IN ('pending_verification','pending_approval','active','suspended','invited','no_access')),
  email_verified_at TEXT,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_login_at TEXT);

CREATE TABLE IF NOT EXISTS sessions(
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created INTEGER NOT NULL, seen INTEGER NOT NULL);

CREATE TABLE IF NOT EXISTS auth_tokens(
  token_hash TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  purpose TEXT NOT NULL CHECK(purpose IN ('verify_email','reset_password','invite')),
  expires INTEGER NOT NULL, used_at TEXT, created_by TEXT, created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS patient_profiles(
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL, phone TEXT, birth_date TEXT, sex TEXT, cpf TEXT, address TEXT,
  is_minor INTEGER NOT NULL DEFAULT 0,
  guardian_name TEXT, guardian_cpf TEXT, guardian_relationship TEXT, guardian_phone TEXT,
  created_by TEXT, deletion_requested_at TEXT);

-- Informações de saúde informadas pelo próprio paciente (separadas do cadastro)
CREATE TABLE IF NOT EXISTS patient_health(
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  objective TEXT, allergies TEXT, medications TEXT, conditions TEXT, emergency_contact TEXT, updated_at TEXT);

CREATE TABLE IF NOT EXISTS professional_profiles(
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT UNIQUE NOT NULL, full_name TEXT NOT NULL, specialty TEXT NOT NULL,
  discipline TEXT NOT NULL CHECK(discipline IN ('nutricao','psicanalise','outra')),
  registry TEXT, photo TEXT, areas TEXT, institutional_email TEXT,
  permissions TEXT NOT NULL DEFAULT '[]');

CREATE TABLE IF NOT EXISTS appointments(
  id TEXT PRIMARY KEY,
  patient_id TEXT REFERENCES users(id),
  professional_id TEXT NOT NULL REFERENCES users(id),
  guest_name TEXT, guest_phone TEXT, guest_email TEXT,
  date TEXT NOT NULL, time TEXT NOT NULL, duration_min INTEGER NOT NULL, service TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('agendada','aguardando_confirmacao','confirmada','chegou','em_atendimento','realizada','reagendamento_solicitado','cancelada','falta')),
  notes TEXT, source TEXT NOT NULL, created_by TEXT, created_at TEXT NOT NULL, updated_at TEXT,
  version INTEGER NOT NULL DEFAULT 1, idem_key TEXT UNIQUE, cancel_reason TEXT, updated_by TEXT, rescheduled_from TEXT,
  google_event_id TEXT, google_etag TEXT, wa_consent INTEGER);

CREATE TABLE IF NOT EXISTS encounters(
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES users(id),
  professional_id TEXT NOT NULL REFERENCES users(id),
  appointment_id TEXT REFERENCES appointments(id),
  date TEXT NOT NULL, time TEXT, service TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('rascunho','finalizado')),
  released_to_patient INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, finalized_at TEXT);

CREATE TABLE IF NOT EXISTS clinical_records(
  id TEXT PRIMARY KEY,
  encounter_id TEXT UNIQUE NOT NULL REFERENCES encounters(id),
  template TEXT NOT NULL CHECK(template IN ('nutricao','psicanalise')),
  data TEXT NOT NULL,            -- campos do formulário (JSON)
  patient_summary TEXT,          -- orientações liberadas ao paciente
  confidential INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS clinical_record_addenda(
  id TEXT PRIMARY KEY,
  record_id TEXT NOT NULL REFERENCES clinical_records(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL, created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS measurements(
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES users(id),
  encounter_id TEXT NOT NULL REFERENCES encounters(id),
  professional_id TEXT NOT NULL REFERENCES users(id),
  date TEXT NOT NULL, weight REAL, height REAL, body_fat REAL, lean_mass REAL, waist REAL, hip REAL);

CREATE TABLE IF NOT EXISTS documents(
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES users(id),
  uploaded_by TEXT NOT NULL REFERENCES users(id),
  encounter_id TEXT REFERENCES encounters(id),
  title TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, sha256 TEXT NOT NULL,
  visibility TEXT NOT NULL CHECK(visibility IN ('privado','paciente')),
  created_at TEXT NOT NULL, removed_at TEXT);

-- Foto de perfil do paciente (opcional, enviada por ele, imagem pequena redimensionada no navegador)
CREATE TABLE IF NOT EXISTS patient_photos(
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  mime TEXT NOT NULL, data BLOB NOT NULL, updated_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS document_chunks(
  document_id TEXT NOT NULL REFERENCES documents(id),
  idx INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(document_id, idx));

CREATE TABLE IF NOT EXISTS download_links(
  token_hash TEXT PRIMARY KEY, document_id TEXT NOT NULL REFERENCES documents(id),
  user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);

CREATE TABLE IF NOT EXISTS patient_professional_relationships(
  patient_id TEXT NOT NULL REFERENCES users(id),
  professional_id TEXT NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'ativo' CHECK(status IN ('ativo','encerrado')),
  since TEXT NOT NULL, PRIMARY KEY(patient_id, professional_id));

-- Compartilhamento formal de um atendimento entre profissionais (justificativa + autorização)
CREATE TABLE IF NOT EXISTS record_shares(
  id TEXT PRIMARY KEY,
  encounter_id TEXT NOT NULL REFERENCES encounters(id),
  from_professional TEXT NOT NULL REFERENCES users(id),
  to_professional TEXT NOT NULL REFERENCES users(id),
  justification TEXT NOT NULL, patient_authorized INTEGER NOT NULL,
  created_at TEXT NOT NULL, revoked_at TEXT);

CREATE TABLE IF NOT EXISTS notifications(
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, body TEXT, section TEXT, read_at TEXT, created_at TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS consents(
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL, version TEXT NOT NULL, granted_by TEXT, granted_at TEXT NOT NULL, revoked_at TEXT, details TEXT);

CREATE TABLE IF NOT EXISTS audit_logs(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at TEXT NOT NULL, actor_id TEXT, actor_role TEXT, action TEXT NOT NULL,
  resource_type TEXT, resource_id TEXT, patient_id TEXT, outcome TEXT NOT NULL DEFAULT 'ok', ip_hash TEXT);

-- Ferramentas clínicas de nutrição (avaliação, gasto energético, plano alimentar, prescrição, exames, metas, orientações)
-- patient_id NULL = item da biblioteca do próprio profissional (modelos e alimentos próprios). Isolado por profissional.
CREATE TABLE IF NOT EXISTS nutrition_items(
  id TEXT PRIMARY KEY,
  patient_id TEXT REFERENCES users(id),
  professional_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL,
  title TEXT NOT NULL, data TEXT NOT NULL, date TEXT NOT NULL,
  released INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, removed_at TEXT);

-- Diário alimentar do paciente (texto, foto opcional e água), com retorno do profissional
CREATE TABLE IF NOT EXISTS food_diary(
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date TEXT NOT NULL, time TEXT, meal TEXT NOT NULL, text TEXT, water_ml INTEGER, feeling TEXT,
  photo_mime TEXT, photo BLOB,
  comment TEXT, comment_by TEXT REFERENCES users(id), commented_at TEXT,
  created_at TEXT NOT NULL);

-- Financeiro do consultório (uso interno do profissional, valores em centavos)
CREATE TABLE IF NOT EXISTS finance_entries(
  id TEXT PRIMARY KEY,
  professional_id TEXT NOT NULL REFERENCES users(id),
  patient_id TEXT REFERENCES users(id),
  kind TEXT NOT NULL, date TEXT NOT NULL, description TEXT NOT NULL, amount_cents INTEGER NOT NULL,
  method TEXT NOT NULL, status TEXT NOT NULL,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, removed_at TEXT);

-- Corpus Intelligence · agenda: serviços (duração e intervalo), horário de atendimento, bloqueios e histórico
CREATE TABLE IF NOT EXISTS services(
  id TEXT PRIMARY KEY, name TEXT NOT NULL, duration_min INTEGER NOT NULL CHECK(duration_min BETWEEN 5 AND 480),
  buffer_min INTEGER NOT NULL DEFAULT 0 CHECK(buffer_min BETWEEN 0 AND 120), active INTEGER NOT NULL DEFAULT 1, updated_at TEXT);

CREATE TABLE IF NOT EXISTS availability(
  professional_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK(weekday BETWEEN 0 AND 6), start_time TEXT NOT NULL, end_time TEXT NOT NULL,
  PRIMARY KEY(professional_id, weekday, start_time));

-- professional_id NULL = bloqueio da clínica inteira (feriado, reforma)
CREATE TABLE IF NOT EXISTS schedule_blocks(
  id TEXT PRIMARY KEY, professional_id TEXT REFERENCES users(id),
  date TEXT NOT NULL, start_time TEXT NOT NULL, end_time TEXT NOT NULL, reason TEXT,
  created_by TEXT, created_at TEXT NOT NULL, removed_at TEXT);

CREATE TABLE IF NOT EXISTS appointment_history(
  id INTEGER PRIMARY KEY AUTOINCREMENT, appointment_id TEXT NOT NULL REFERENCES appointments(id),
  at TEXT NOT NULL, actor_id TEXT, actor_role TEXT, action TEXT NOT NULL, detail TEXT);

-- Fila de tarefas (lembretes, mensagens, convites, sincronização). dedupe_key impede tarefa repetida.
CREATE TABLE IF NOT EXISTS jobs(
  id TEXT PRIMARY KEY, kind TEXT NOT NULL, ref_id TEXT, run_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pendente','executando','concluido','falhou','cancelado','ignorado')),
  attempts INTEGER NOT NULL DEFAULT 0, max_attempts INTEGER NOT NULL DEFAULT 5,
  dedupe_key TEXT UNIQUE NOT NULL, payload TEXT, result TEXT, last_error TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);

-- Registro técnico das integrações (sem dados clínicos)
CREATE TABLE IF NOT EXISTS integration_logs(
  id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT NOT NULL, service TEXT NOT NULL, action TEXT NOT NULL,
  outcome TEXT NOT NULL, ref_id TEXT, detail TEXT);

-- Integrações externas (Fases 3 e 4). Tokens sempre cifrados (AES-GCM) com chave que fica só nos segredos do Worker
CREATE TABLE IF NOT EXISTS integration_accounts(
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, provider TEXT NOT NULL,
  account_email TEXT, calendar_id TEXT NOT NULL DEFAULT 'primary', refresh_token TEXT, access_token TEXT, access_exp INTEGER,
  status TEXT NOT NULL CHECK(status IN ('ativo','revogado','erro')), last_sync_at TEXT, last_error TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY(user_id, provider));
CREATE TABLE IF NOT EXISTS oauth_states(
  state TEXT PRIMARY KEY, user_id TEXT NOT NULL, verifier TEXT NOT NULL, expires_at INTEGER NOT NULL);
-- horários ocupados na agenda externa do profissional (só início e fim, sem título nem detalhes)
CREATE TABLE IF NOT EXISTS external_busy(
  professional_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, date TEXT NOT NULL,
  start_time TEXT NOT NULL, end_time TEXT NOT NULL, ext_id TEXT);
-- mensagens do WhatsApp (enviadas e recebidas). job_id único garante um envio por tarefa
CREATE TABLE IF NOT EXISTS wa_messages(
  id TEXT PRIMARY KEY, direction TEXT NOT NULL CHECK(direction IN ('out','in')), job_id TEXT UNIQUE,
  appointment_id TEXT, user_id TEXT, phone TEXT NOT NULL, kind TEXT, template TEXT, body TEXT,
  status TEXT NOT NULL, wamid TEXT UNIQUE, error TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
-- preferências de comunicação do paciente (autorização para WhatsApp)
CREATE TABLE IF NOT EXISTS comm_prefs(
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, whatsapp INTEGER, pos_consulta INTEGER,
  source TEXT, updated_at TEXT NOT NULL);
-- conversas do WhatsApp (Central de mensagens e Corpus Assistente). bot=0 quando a equipe assume
CREATE TABLE IF NOT EXISTS wa_conversas(
  id TEXT PRIMARY KEY, phone TEXT NOT NULL UNIQUE, user_id TEXT, nome TEXT,
  estado TEXT NOT NULL CHECK(estado IN ('aberta','aguardando','humano','resolvida')), bot INTEGER NOT NULL DEFAULT 1,
  assumido_por TEXT, nao_lidas INTEGER NOT NULL DEFAULT 0, ultima_in TEXT, ultima_out TEXT, pendente_desde TEXT,
  resp_total_ms INTEGER NOT NULL DEFAULT 0, resp_n INTEGER NOT NULL DEFAULT 0, proposta TEXT, proposta_em TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
-- números que pediram para não receber mensagens automáticas (SAIR / PARAR)
CREATE TABLE IF NOT EXISTS wa_optout(phone TEXT PRIMARY KEY, at TEXT NOT NULL);

-- Instrumentos de acompanhamento por profissional (dados em JSON validados pelo catálogo)
-- confidential=1 para psicanálise. Só o autor lê.
CREATE TABLE IF NOT EXISTS clinical_instruments(
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES users(id),
  professional_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL, date TEXT NOT NULL, data TEXT NOT NULL,
  confidential INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL, removed_at TEXT);
CREATE INDEX IF NOT EXISTS idx_instr_pac ON clinical_instruments(patient_id, professional_id, date);

-- Nota de alinhamento interdisciplinar escrita pela psicanálise. A nutrição só vê com authorized=1
CREATE TABLE IF NOT EXISTS interdisciplinary_notes(
  id TEXT PRIMARY KEY,
  patient_id TEXT NOT NULL REFERENCES users(id),
  author_id TEXT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL, authorized INTEGER NOT NULL DEFAULT 0, authorized_at TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_alinh_pac ON interdisciplinary_notes(patient_id, authorized);

-- Pré-consulta opcional preenchida depois do agendamento (pelo link do site ou pelo portal do paciente)
CREATE TABLE IF NOT EXISTS pre_checkins(
  appointment_id TEXT PRIMARY KEY,
  token_hash TEXT UNIQUE, expires INTEGER NOT NULL DEFAULT 0,
  goal TEXT, medications TEXT, brings_exams TEXT, notes TEXT,
  filled_by TEXT, filled_at TEXT, updated_at TEXT);

CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS rate_limits(key TEXT PRIMARY KEY, n INTEGER NOT NULL, window INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS admin_setup(id INTEGER PRIMARY KEY CHECK(id = 1), used_at TEXT NOT NULL);

CREATE INDEX IF NOT EXISTS ix_users_role ON users(role, status);
CREATE INDEX IF NOT EXISTS ix_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS ix_tokens_user ON auth_tokens(user_id, purpose);
CREATE INDEX IF NOT EXISTS ix_pp_phone ON patient_profiles(phone);
CREATE INDEX IF NOT EXISTS ix_busy ON external_busy(professional_id, date);
CREATE INDEX IF NOT EXISTS ix_wa_phone ON wa_messages(phone, created_at);
CREATE INDEX IF NOT EXISTS ix_wa_appt ON wa_messages(appointment_id);
CREATE INDEX IF NOT EXISTS ix_pp_cpf ON patient_profiles(cpf);
CREATE INDEX IF NOT EXISTS ix_pp_name ON patient_profiles(full_name);
CREATE INDEX IF NOT EXISTS ix_appt_prof ON appointments(professional_id, date);
CREATE INDEX IF NOT EXISTS ix_appt_pat ON appointments(patient_id, date);
CREATE INDEX IF NOT EXISTS ix_appt_date ON appointments(date, status);
CREATE INDEX IF NOT EXISTS ix_enc_prof ON encounters(professional_id, patient_id, date);
CREATE INDEX IF NOT EXISTS ix_enc_pat ON encounters(patient_id, date);
CREATE INDEX IF NOT EXISTS ix_add_rec ON clinical_record_addenda(record_id);
CREATE INDEX IF NOT EXISTS ix_meas_pat ON measurements(patient_id, date);
CREATE INDEX IF NOT EXISTS ix_doc_pat ON documents(patient_id);
CREATE INDEX IF NOT EXISTS ix_rel_prof ON patient_professional_relationships(professional_id, status);
CREATE INDEX IF NOT EXISTS ix_share_to ON record_shares(to_professional, encounter_id);
CREATE INDEX IF NOT EXISTS ix_notif_user ON notifications(user_id, read_at);
CREATE INDEX IF NOT EXISTS ix_audit_at ON audit_logs(at);
CREATE INDEX IF NOT EXISTS ix_audit_patient ON audit_logs(patient_id);
CREATE INDEX IF NOT EXISTS ix_audit_actor ON audit_logs(actor_id);
CREATE INDEX IF NOT EXISTS ix_nut_prof ON nutrition_items(professional_id, patient_id, kind);
CREATE INDEX IF NOT EXISTS ix_nut_pac ON nutrition_items(patient_id, released);
CREATE INDEX IF NOT EXISTS ix_diario_pac ON food_diary(patient_id, date);
CREATE INDEX IF NOT EXISTS ix_fin_prof ON finance_entries(professional_id, date);
CREATE INDEX IF NOT EXISTS ix_blocks ON schedule_blocks(date, professional_id);
CREATE INDEX IF NOT EXISTS ix_hist_appt ON appointment_history(appointment_id);
CREATE INDEX IF NOT EXISTS ix_jobs_fila ON jobs(status, run_at);
CREATE INDEX IF NOT EXISTS ix_jobs_ref ON jobs(ref_id, status);
CREATE INDEX IF NOT EXISTS ix_intlog ON integration_logs(service, at)
`;

// Papéis e permissões (negado por padrão: só o que está listado é permitido)
export const ROLES = {
  patient: {
    description: "Paciente: acessa apenas a própria conta",
    permissions: ["perfil.proprio", "consultas.proprias", "historico.liberado", "documentos.liberados", "privacidade.proprio"]
  },
  professional: {
    description: "Profissional: agenda própria e prontuários dos pacientes que atendeu",
    permissions: ["agenda.propria", "pacientes.vinculados", "prontuario.proprio", "atendimento.registrar", "documentos.enviar"]
  },
  admin: {
    description: "Administração: cadastros, contas, agenda, indicadores e auditoria. Sem acesso a conteúdo clínico.",
    permissions: ["usuarios.gerir", "profissionais.gerir", "agenda.gerir", "indicadores.ver", "auditoria.ver", "config.gerir"]
  }
};

// Permissões extras que o admin liga/desliga por profissional
export const PERMISSOES_PROF = {
  "documentos.enviar": "Enviar documentos aos pacientes",
  "agenda.editar": "Criar e alterar consultas na própria agenda",
  "compartilhar.registros": "Compartilhar atendimentos com outro profissional (com justificativa)",
  "pacientes.cadastrar": "Cadastrar pacientes atendidos presencialmente"
};
export const PERMISSOES_PADRAO = Object.keys(PERMISSOES_PROF);
