import axiosClient from './axiosClient';

export const fetchAiInsights = async () => {
  const { data } = await axiosClient.get('/ai/insights');
  return data.data;
};

export const fetchProductAiSummary = async (productId) => {
  const { data } = await axiosClient.get(`/ai/product/${productId}/summary`);
  return data.data;
};

export const fetchHealthStatus = async () => {
  const { data } = await axiosClient.get('/health');
  return data.data;
};

