import axios from 'axios';

// Create an Axios instance
const apiClient = axios.create({
  timeout: 10000
});

// Example request interceptor
apiClient.interceptors.request.use(config => {
  // Add auth token or other headers if needed
  // config.headers.Authorization = `Bearer ${token}`;
  return config;
}, error => {
  return Promise.reject(error);
});

// Example response interceptor
apiClient.interceptors.response.use(response => {
  return response;
}, error => {
  // Handle errors globally
  return Promise.reject(error);
});

export default apiClient;