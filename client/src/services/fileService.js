import api from './api';

export const fileService = {
  async uploadFiles(files) {
    const formData = new FormData();
    Array.from(files).forEach((file) => {
      formData.append('files', file);
    });
    const { data } = await api.post('/files/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
  async listFiles() {
    const { data } = await api.get('/files');
    return data;
  },
  async analyzeFile(payload) {
    const { data } = await api.post('/files/analyze', payload);
    return data;
  },
  async deleteFile(id) {
    const { data } = await api.delete(`/files/${id}`);
    return data;
  },
};
