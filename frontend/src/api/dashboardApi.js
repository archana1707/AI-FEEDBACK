import axiosClient from './axiosClient';

export const fetchDashboardStats = async () => {
  const { data } = await axiosClient.get('/dashboard/stats');
  return data.data;
};

export const fetchDashboardTrends = async (days = 30) => {
  const { data } = await axiosClient.get('/dashboard/trends', { params: { days } });
  return data.data;
};

export const fetchSentimentDistribution = async () => {
  const { data } = await axiosClient.get('/dashboard/sentiment');
  return data.data;
};

