// Capa de almacenamiento: todo se guarda en localStorage, en este dispositivo.
// Estructura pensada para poder exportar/importar como copia de seguridad.

const KEYS = {
  PROFILE: 'nt_profile_v1',
  SETTINGS: 'nt_settings_v1',
  LOGS: 'nt_logs_v1',
  RECURRENTS: 'nt_recurrents_v1',
};

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    console.error('Error leyendo', key, e);
    return fallback;
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error('Error guardando', key, e);
    throw new Error('No se pudo guardar. ¿Tienes el almacenamiento lleno o el modo privado activado?');
  }
}

function defaultProfile() {
  return {
    onboarded: false,
    sex: 'female',
    age: null,
    heightCm: null,
    weightKg: null,
    activityLevel: 'moderate',
    goalType: 'maintain',
    goalIntensity: 'moderate',
    calorieGoal: 2000,
    macroGoals: { protein: 100, carbs: 250, fat: 65 },
    waterGoalMl: 2000,
    waterPresets: [100, 200, 250, 330, 500, 750],
  };
}

function defaultSettings() {
  return { geminiApiKey: '', geminiModel: 'gemini-2.5-flash' };
}

function todayStr() {
  const d = new Date();
  return dateToStr(d);
}

function dateToStr(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const Storage = {
  todayStr,
  dateToStr,

  getProfile() {
    return { ...defaultProfile(), ...readJSON(KEYS.PROFILE, {}) };
  },
  saveProfile(patch) {
    const current = this.getProfile();
    const next = { ...current, ...patch };
    writeJSON(KEYS.PROFILE, next);
    return next;
  },

  getSettings() {
    return { ...defaultSettings(), ...readJSON(KEYS.SETTINGS, {}) };
  },
  saveSettings(patch) {
    const current = this.getSettings();
    const next = { ...current, ...patch };
    writeJSON(KEYS.SETTINGS, next);
    return next;
  },

  getAllLogs() {
    return readJSON(KEYS.LOGS, {});
  },
  saveAllLogs(logs) {
    writeJSON(KEYS.LOGS, logs);
  },

  getDay(dateStr) {
    const logs = this.getAllLogs();
    return logs[dateStr] || { meals: [], water: [] };
  },
  saveDay(dateStr, day) {
    const logs = this.getAllLogs();
    logs[dateStr] = day;
    this.saveAllLogs(logs);
  },

  addMeal(dateStr, meal) {
    const day = this.getDay(dateStr);
    day.meals.push({ id: crypto.randomUUID(), time: new Date().toISOString(), ...meal });
    this.saveDay(dateStr, day);
    return day;
  },
  removeMeal(dateStr, id) {
    const day = this.getDay(dateStr);
    day.meals = day.meals.filter((m) => m.id !== id);
    this.saveDay(dateStr, day);
    return day;
  },

  addWater(dateStr, ml) {
    const day = this.getDay(dateStr);
    day.water.push({ id: crypto.randomUUID(), time: new Date().toISOString(), ml });
    this.saveDay(dateStr, day);
    return day;
  },
  removeWater(dateStr, id) {
    const day = this.getDay(dateStr);
    day.water = day.water.filter((w) => w.id !== id);
    this.saveDay(dateStr, day);
    return day;
  },

  // ----- Comidas recurrentes (plantillas creadas a partir de una foto) -----

  getRecurrents() {
    return readJSON(KEYS.RECURRENTS, []);
  },
  saveRecurrents(list) {
    writeJSON(KEYS.RECURRENTS, list);
  },
  addRecurrent(template) {
    const list = this.getRecurrents();
    const entry = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...template };
    list.unshift(entry);
    this.saveRecurrents(list);
    return entry;
  },
  removeRecurrent(id) {
    const list = this.getRecurrents().filter((r) => r.id !== id);
    this.saveRecurrents(list);
    return list;
  },

  exportAll() {
    return {
      exportedAt: new Date().toISOString(),
      app: 'NutriTrack',
      version: 2,
      profile: this.getProfile(),
      settings: { ...this.getSettings(), geminiApiKey: this.getSettings().geminiApiKey ? '(guardada, no incluida por seguridad)' : '' },
      logs: this.getAllLogs(),
      recurrents: this.getRecurrents(),
    };
  },
  importAll(data) {
    if (!data || typeof data !== 'object') throw new Error('Archivo inválido');
    if (data.profile) writeJSON(KEYS.PROFILE, { ...defaultProfile(), ...data.profile });
    if (data.logs) writeJSON(KEYS.LOGS, data.logs);
    if (data.recurrents) writeJSON(KEYS.RECURRENTS, data.recurrents);
  },
  clearAll() {
    localStorage.removeItem(KEYS.PROFILE);
    localStorage.removeItem(KEYS.LOGS);
    localStorage.removeItem(KEYS.RECURRENTS);
    // La clave de API y ajustes se conservan a propósito para no tener que volver a pegarla.
  },
};
