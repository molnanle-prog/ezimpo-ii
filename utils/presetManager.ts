
import { PaperPreset, JobTemplate } from '../types';
import { DEFAULT_JOB_TEMPLATES } from '../constants/defaultTemplates';

const USER_PRESETS_KEY = 'ezimpo_user_presets';
const JOB_TEMPLATES_KEY = 'ezimpo_job_templates';

export const getPaperPresets = (): PaperPreset[] => {
  try {
    const data = localStorage.getItem(USER_PRESETS_KEY);
    if (!data) return [];
    
    // [Safety] Handle empty string or invalid JSON
    if (data.trim() === '') return [];
    
    return JSON.parse(data);
  } catch (e) {
    console.warn("Corrupted Paper Presets found. Resetting...", e);
    try { localStorage.removeItem(USER_PRESETS_KEY); } catch(err) {}
    return [];
  }
};

export const savePaperPresets = (presets: PaperPreset[]): void => {
  try {
    localStorage.setItem(USER_PRESETS_KEY, JSON.stringify(presets));
  } catch (e) {
    console.error("Failed to save paper presets:", e);
  }
};

export const getJobTemplates = (): JobTemplate[] => {
  let userTemplates: JobTemplate[] = [];
  try {
    const data = localStorage.getItem(JOB_TEMPLATES_KEY);
    if (data && data.trim() !== '') {
      const parsed: JobTemplate[] = JSON.parse(data);
      // Filter out duplicates if any
      userTemplates = parsed.filter(t => 
          !DEFAULT_JOB_TEMPLATES.some(dt => dt.createdAt === t.createdAt)
      );
    }
  } catch (e) {
    console.warn("Corrupted Job Templates found. Resetting...", e);
    try { localStorage.removeItem(JOB_TEMPLATES_KEY); } catch(err) {}
    userTemplates = [];
  }
  // Return merged templates
  return [...DEFAULT_JOB_TEMPLATES, ...userTemplates];
};

export const saveJobTemplates = (templates: JobTemplate[]): void => {
  try {
    const userTemplates = templates.filter(t => !t.isDefault);
    localStorage.setItem(JOB_TEMPLATES_KEY, JSON.stringify(userTemplates));
  } catch (e) {
    console.error("Failed to save job templates:", e);
  }
};
