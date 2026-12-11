import axiosClient from './axiosClient';

export const fetchFeedback = async (params = {}) => {
  const { data } = await axiosClient.get('/feedback', { params });
  return data.data;
};

export const createFeedback = async (payload) => {
  const { data } = await axiosClient.post('/feedback', payload);
  return data;
};

export const updateFeedback = async (id, payload) => {
  const { data } = await axiosClient.put(`/feedback/${id}`, payload);
  return data;
};

export const deleteFeedback = async (id) => {
  const { data } = await axiosClient.delete(`/feedback/${id}`);
  return data;
};

export const retryFeedbackAnalysis = async (id) => {
  const { data } = await axiosClient.post(`/feedback/${id}/analyze`);
  return data;
};

