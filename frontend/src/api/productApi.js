import axiosClient from './axiosClient';

export const fetchProducts = async (params = {}) => {
  const { data } = await axiosClient.get('/products', { params });
  return data.data;
};

export const createProduct = async (payload) => {
  const { data } = await axiosClient.post('/products', payload);
  return data.data;
};

export const updateProduct = async (id, payload) => {
  const { data } = await axiosClient.put(`/products/${id}`, payload);
  return data.data;
};

export const deleteProduct = async (id) => {
  const { data } = await axiosClient.delete(`/products/${id}`);
  return data;
};

