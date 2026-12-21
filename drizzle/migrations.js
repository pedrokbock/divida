// This file is required for Expo/React Native SQLite migrations - https://orm.drizzle.team/quick-sqlite/expo

import journal from './meta/_journal.json';
import m0000 from './0000_init.sql';
import m0001 from './0001_contrato_alvos.sql';
import m0002 from './0002_ausencia.sql';
import m0003 from './0003_regras_por_app.sql';
import m0004 from './0004_modelo_todoist.sql';
import m0005 from './0005_categorias_de_apps.sql';
import m0006 from './0006_limite_de_tempo.sql';
import m0007 from './0007_descricao_duracao.sql';
import m0008 from './0008_lembrete_por_tarefa.sql';

  export default {
    journal,
    migrations: {
      m0000,
m0001,
m0002,
m0003,
m0004,
m0005,
m0006,
m0007,
m0008
    }
  }
  