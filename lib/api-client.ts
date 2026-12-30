import axios, { AxiosInstance } from 'axios';

const API_URL = '/api';

class APIClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: API_URL,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // The bundled API wraps payloads; the optional Express API returns them directly.
    this.client.interceptors.response.use((response) => {
      if (response.data?.success === true && 'data' in response.data) {
        response.data = response.data.data;
      }
      return response;
    });
  }

  // Auth endpoints
  async register(email: string, password: string, username: string) {
    const response = await this.client.post('/auth/register', { email, password, username });
    return response.data;
  }

  async login(email: string, password: string) {
    const response = await this.client.post('/auth/login', { email, password });
    return response.data;
  }

  async logout() {
    await this.client.post('/auth/logout',{});
  }

  async getCurrentUser() {
    return this.client.get('/auth/me');
  }

  async updateProfile(profile: any) {
    return this.client.put('/auth/profile', { profile });
  }

  // Component endpoints
  async getComponents(query?: any) {
    return this.client.get('/components', { params: query });
  }

  async getComponentsByType(type: string, limit = 50) {
    return this.client.get(`/components/type/${type}`, { params: { limit } });
  }

  async getComponent(id: string) {
    return this.client.get(`/components/${id}`);
  }

  // Build endpoints
  async getMyBuilds() {
    return this.client.get('/builds');
  }

  async getPublicBuilds() {
    return this.client.get('/builds/public/trending');
  }

  async getBuild(id: string) {
    return this.client.get(`/builds/${id}`);
  }

  async createBuild(data: any) {
    return this.client.post('/builds', data);
  }

  async updateBuild(id: string, data: any) {
    return this.client.put(`/builds/${id}`, data);
  }

  async deleteBuild(id: string) {
    return this.client.delete(`/builds/${id}`);
  }

  async cloneBuild(id: string) {
    return this.client.post(`/builds/${id}/clone`);
  }

  async likeBuild(id: string) {
    return this.client.post(`/builds/${id}/like`);
  }

  // Community endpoints
  async getForumPosts(category?: string) {
    return this.client.get('/community/forums', { params: { category } });
  }

  async getForumPost(id: string) {
    return this.client.get(`/community/forums/${id}`);
  }

  async createForumPost(data: any) {
    return this.client.post('/community/forums', data);
  }

  async getReviews(buildId: string) {
    return this.client.get(`/community/reviews/${buildId}`);
  }

  async createReview(data: any) {
    return this.client.post('/community/reviews', data);
  }

  async markReviewHelpful(id: string) {
    return this.client.post(`/community/reviews/${id}/helpful`);
  }

  // Performance endpoints
  async getBenchmarks(category?: string) {
    return this.client.get('/performance/benchmarks', { params: { category } });
  }

  async getBuildBenchmarks(buildId: string) {
    return this.client.get(`/performance/benchmarks/${buildId}`);
  }

  async createBenchmark(data: any) {
    return this.client.post('/performance/benchmarks', data);
  }

  // RGB endpoints
  async getRGBPresets() {
    return this.client.get('/rgb/presets');
  }

  async updateRGBConfig(buildId: string, config: any) {
    return this.client.put(`/rgb/config/${buildId}`, config);
  }

  async getRGBConfig(buildId: string) {
    return this.client.get(`/rgb/config/${buildId}`);
  }
}

export const apiClient = new APIClient();
