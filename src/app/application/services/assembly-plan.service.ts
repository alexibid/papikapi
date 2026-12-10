import { Injectable, inject } from '@angular/core';
import { isStaticAsset, parseFigureUrl } from '@application/config/figures';
import { FIGURE_ASSET_STRATEGY } from '@application/strategies/figure-asset.strategy';
import { AssemblyPlan } from '@domain/assembly/assembly-plan';
import { readAssemblyPlan } from '@domain/assembly/assembly-plan-reader';

const API_ASSEMBLY_URL_PATTERN =
  /^http:\/\/localhost:4500\/api\/v1\/models\/([^/?#]+)\/assembly(?:\?.*)?$/;

@Injectable({ providedIn: 'root' })
export class AssemblyPlanService {
  private readonly strategy = inject(FIGURE_ASSET_STRATEGY);

  async load(url: string): Promise<AssemblyPlan> {
    const endpoint = await this.resolveEndpoint(url);
    const response = await fetch(endpoint, { cache: 'no-store' });
    if (!isStaticAsset(response)) {
      throw new Error(`${response.status} ${response.statusText}`);
    }
    return readAssemblyPlan(await response.json());
  }

  private resolveEndpoint(url: string): Promise<string> {
    const asset = parseFigureUrl(url);
    if (asset) {
      return this.strategy.resolveAssemblyPlanUrl(asset.figureId);
    }
    const apiMatch = url.match(API_ASSEMBLY_URL_PATTERN);
    if (apiMatch) {
      return this.strategy.resolveAssemblyPlanUrl(decodeURIComponent(apiMatch[1]), url);
    }
    throw new Error(`Invalid assembly plan URL: ${url}`);
  }
}
