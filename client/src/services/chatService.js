import api from './api';

export const chatService = {
  async getConversations(params = {}) {
    const { data } = await api.get('/chat/conversations', { params });
    return data;
  },
  async createConversation(payload = {}) {
    const { data } = await api.post('/chat/conversations', payload);
    return data;
  },
  async getConversation(id) {
    const { data } = await api.get(`/chat/${id}`);
    return data;
  },
  async updateConversation(id, payload) {
    const { data } = await api.put(`/chat/${id}`, payload);
    return data;
  },
  async deleteConversation(id) {
    const { data } = await api.delete(`/chat/${id}`);
    return data;
  },
  async clearAllHistory() {
    const { data } = await api.delete('/chat/history/all');
    return data;
  },
  async submitFeedback(conversationId, messageId, feedback) {
    const { data } = await api.post(`/chat/${conversationId}/messages/${messageId}/feedback`, {
      feedback,
    });
    return data;
  },
  async toggleShare(conversationId, enable) {
    const { data } = await api.post(`/chat/${conversationId}/share`, { enable });
    return data;
  },
  async getSharedConversation(shareToken) {
    const { data } = await api.get(`/chat/shared/${shareToken}`);
    return data;
  },
  async exportConversation(conversationId, format = 'txt') {
    const response = await api.get(`/chat/${conversationId}/export`, {
      params: { format },
      responseType: 'blob',
    });
    return response.data;
  },
};
