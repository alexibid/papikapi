import { AssemblyPlan } from '@domain/assembly/assembly-plan';

export const ASSEMBLY_PLAN_MOCK: AssemblyPlan = {
  pieces: [
    {
      number: 1,
      faces: [
        {
          id: 1,
          parent: 0,
          depth: 0,
          colour: '#ff6600',
          polygon: [
            [0, 0],
            [1, 0],
            [0, 1],
          ],
          solid: [
            [0, 0, 0],
            [1, 0, 0],
            [0, 1, 0],
          ],
        },
      ],
      tray: [0, 0],
      size: [10, 10],
      progressStart: 0,
      progressEnd: 1,
    },
  ],
};

export const ASSEMBLY_PLAN_API_URLS = {
  foxPlanPath: '/figures/fox/assembly.json?v=1',
  foxDirectPath: '/figures/fox/assembly.json',
  foxApiUrl: 'http://localhost:4500/api/v1/models/fox/assembly',
  nonFigurePath: '/scene/cloud.webp',
  emptyPath: '',
} as const;

export const BUILD_ASSET_EXPECTATIONS = {
  excludedGlob: '*/assembly.json',
  modelsInput: 'apps/papikapi-api/public/models',
  retainedFigureGlobs: ['*/model.glb', '*/sheets.pdf', '*/preview-*.png', '*/art.jpeg', 'index.json'],
  emptyAssetsConfig: { targets: { build: { options: { assets: [] } } } },
  malformedTargetsConfig: { targets: {} },
  malformedBuildOptionsConfig: { targets: { build: { options: {} } } },
  singleValidAndInvalidAssetConfig: {
    targets: {
      build: {
        options: {
          assets: [
            'invalid-entry',
            { glob: '*/model.glb', input: 'apps/papikapi-api/public/models', output: '/figures' },
          ],
        },
      },
    },
  },
} as const;
