import { TestBed } from '@angular/core/testing';
import projectJson from '../../../../project.json';
import { AssemblyPlanService } from './assembly-plan.service';
import { FigureAssetsService } from './figure-assets.service';
import {
  ASSEMBLY_PLAN_API_URLS,
  ASSEMBLY_PLAN_MOCK,
  BUILD_ASSET_EXPECTATIONS,
} from './assembly-plan.service.mock';

interface BuildAssetEntry {
  readonly glob: string;
  readonly input: string;
  readonly output?: string;
  readonly ignore?: readonly string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBuildAssetEntry(value: unknown): value is BuildAssetEntry {
  if (!isRecord(value)) {
    return false;
  }
  const glob = value['glob'];
  const input = value['input'];
  const output = value['output'];
  return (
    typeof glob === 'string' &&
    typeof input === 'string' &&
    (output === undefined || typeof output === 'string')
  );
}

function readBuildAssets(rawProject: unknown): readonly BuildAssetEntry[] {
  if (!isRecord(rawProject)) {
    throw new Error('Project configuration must be an object');
  }
  const targets = rawProject['targets'];
  if (!isRecord(targets)) {
    throw new Error('Project configuration is missing targets');
  }
  const build = targets['build'];
  if (!isRecord(build)) {
    throw new Error('Project configuration is missing build target');
  }
  const options = build['options'];
  if (!isRecord(options) || !Array.isArray(options['assets'])) {
    throw new Error('Project build options are missing assets array');
  }
  const assets: BuildAssetEntry[] = [];
  for (const entry of options['assets']) {
    if (isBuildAssetEntry(entry)) {
      assets.push(entry);
    }
  }
  return assets;
}

describe('AssemblyPlanService', () => {
  const assets = { assetUrl: vi.fn(async () => 'blob:from-assets') };

  beforeEach(() => {
    assets.assetUrl.mockClear();
    TestBed.configureTestingModule({
      providers: [{ provide: FigureAssetsService, useValue: assets }],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  describe('exclusive API assembly plan loading', () => {
    it('should request the assembly plan exclusively from the API without falling back to /figures/<id>/assembly.json or Firebase CDN static assembly.json files', async () => {
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(
          new Response(JSON.stringify(ASSEMBLY_PLAN_MOCK), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          })
        );

      const plan = await TestBed.inject(AssemblyPlanService).load(
        ASSEMBLY_PLAN_API_URLS.foxPlanPath
      );

      expect(plan).toEqual(ASSEMBLY_PLAN_MOCK);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith(ASSEMBLY_PLAN_API_URLS.foxApiUrl, {
        cache: 'no-store',
      });
      expect(assets.assetUrl).not.toHaveBeenCalled();
    });

    it('should reject immediately when the API returns HTTP 404 or 500 without falling back to /figures/<id>/assembly.json or Firebase CDN static assembly.json files', async () => {
      const fetchMock = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status: 404 }))
        .mockResolvedValueOnce(new Response(null, { status: 500 }));

      const service = TestBed.inject(AssemblyPlanService);

      await expect(service.load(ASSEMBLY_PLAN_API_URLS.foxDirectPath)).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith(ASSEMBLY_PLAN_API_URLS.foxApiUrl, {
        cache: 'no-store',
      });
      expect(assets.assetUrl).not.toHaveBeenCalled();

      await expect(service.load(ASSEMBLY_PLAN_API_URLS.foxDirectPath)).rejects.toThrow();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(assets.assetUrl).not.toHaveBeenCalled();
    });

    it('should reject immediately when the API returns HTTP 200 with content-type text/html without falling back', async () => {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('<html></html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        })
      );

      await expect(
        TestBed.inject(AssemblyPlanService).load(ASSEMBLY_PLAN_API_URLS.foxDirectPath)
      ).rejects.toThrow();

      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith(ASSEMBLY_PLAN_API_URLS.foxApiUrl, {
        cache: 'no-store',
      });
      expect(assets.assetUrl).not.toHaveBeenCalled();
    });

    it('should fetch an explicit API assembly endpoint URL directly and reject non-figure or empty URLs without calling fetch', async () => {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response(JSON.stringify(ASSEMBLY_PLAN_MOCK), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );
      const service = TestBed.inject(AssemblyPlanService);

      await expect(service.load(ASSEMBLY_PLAN_API_URLS.nonFigurePath)).rejects.toThrow();
      await expect(service.load(ASSEMBLY_PLAN_API_URLS.emptyPath)).rejects.toThrow();
      expect(fetchMock).not.toHaveBeenCalled();

      const plan = await service.load(ASSEMBLY_PLAN_API_URLS.foxApiUrl);
      expect(plan).toEqual(ASSEMBLY_PLAN_MOCK);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledWith(ASSEMBLY_PLAN_API_URLS.foxApiUrl, {
        cache: 'no-store',
      });
      expect(assets.assetUrl).not.toHaveBeenCalled();
    });
  });

  describe('apps/papikapi/project.json build assets', () => {
    it('should no longer bundle */assembly.json static assets from apps/papikapi-api/public/models in apps/papikapi/project.json', () => {
      const buildAssets = readBuildAssets(projectJson);
      const globs = buildAssets.map((entry) => entry.glob);

      expect(globs).not.toContain(BUILD_ASSET_EXPECTATIONS.excludedGlob);
      expect(buildAssets.map((entry) => entry.input)).not.toContain(
        BUILD_ASSET_EXPECTATIONS.modelsInput
      );
      expect(buildAssets).toContainEqual({
        glob: '**/*',
        input: BUILD_ASSET_EXPECTATIONS.publicInput,
        ignore: BUILD_ASSET_EXPECTATIONS.ignoredFigureGlobs,
      });
    });

    it('should throw when project configuration is missing targets or build assets', () => {
      expect(() => readBuildAssets(null)).toThrow('Project configuration must be an object');
      expect(() => readBuildAssets({})).toThrow('Project configuration is missing targets');
      expect(() => readBuildAssets(BUILD_ASSET_EXPECTATIONS.malformedTargetsConfig)).toThrow(
        'Project configuration is missing build target'
      );
      expect(() => readBuildAssets(BUILD_ASSET_EXPECTATIONS.malformedBuildOptionsConfig)).toThrow(
        'Project build options are missing assets array'
      );
    });

    it('should filter out malformed asset entries and handle empty or single asset lists', () => {
      expect(readBuildAssets(BUILD_ASSET_EXPECTATIONS.emptyAssetsConfig)).toEqual([]);
      expect(readBuildAssets(BUILD_ASSET_EXPECTATIONS.singleValidAndInvalidAssetConfig)).toEqual([
        { glob: '*/model.glb', input: BUILD_ASSET_EXPECTATIONS.modelsInput, output: '/figures' },
      ]);
    });
  });
});
