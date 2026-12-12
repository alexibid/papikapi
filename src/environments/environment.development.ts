export const environment: {
  readonly production: boolean;
  readonly apiBaseUrl: string;
  readonly creatorBaseUrl: string;
  readonly studioBaseUrl: string;
  readonly figuresAssetsBaseUrl: string;
} = {
  production: false,
  apiBaseUrl: 'http://localhost:4505',
  creatorBaseUrl: 'http://localhost:4502',
  studioBaseUrl: 'http://localhost:4500',
  figuresAssetsBaseUrl: 'https://ibid-assets.web.app/papikapi/figures',
};
