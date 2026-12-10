import { InjectionToken, inject } from '@angular/core';
import { Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { parseFigureUrl } from '@application/config/figures';
import { FIGURE_ASSET_STRATEGY } from '@application/strategies/figure-asset.strategy';

export type FinalModelLoader = (url: string) => Promise<Group>;

export const FINAL_MODEL_LOADER = new InjectionToken<FinalModelLoader>('FINAL_MODEL_LOADER', {
  providedIn: 'root',
  factory: () => {
    const strategy = inject(FIGURE_ASSET_STRATEGY);
    const loader = new GLTFLoader();
    const load = async (url: string): Promise<Group> => (await loader.loadAsync(url)).scene;

    return async (url) => {
      const asset = parseFigureUrl(url);
      if (!asset) {
        return load(url);
      }
      const candidates = await strategy.modelCandidates(asset.figureId, asset.file, url);
      let lastError: unknown;
      for (const candidate of candidates) {
        try {
          return await load(candidate);
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError;
    };
  },
});
