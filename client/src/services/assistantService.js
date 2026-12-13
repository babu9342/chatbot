import api from './api';

export const assistantService = {
  async getAssistants() {
    const { data } = await api.get('/assistants');
    return data;
  },
  async createAssistant(payload) {
    const { data } = await api.post('/assistants', payload);
    return data;
  },
  async updateAssistant(id, payload) {
    const { data } = await api.put(`/assistants/${id}`, payload);
    return data;
  },
  async deleteAssistant(id) {
    const { data } = await api.delete(`/assistants/${id}`);
    return data;
  },
};
