import { Injectable } from '@angular/core';
import { isStaticAsset, parseFigureUrl } from '@application/config/figures';
import { AssemblyPlan } from '@domain/assembly/assembly-plan';
import { readAssemblyPlan } from '@domain/assembly/assembly-plan-reader';

const API_ASSEMBLY_URL_PATTERN =
  /^http:\/\/localhost:4500\/api\/v1\/models\/[^/?#]+\/assembly(?:\?.*)?$/;

@Injectable({ providedIn: 'root' })
export class AssemblyPlanService {
  async load(url: string): Promise<AssemblyPlan> {
    const endpoint = this.resolveApiEndpoint(url);
    const response = await fetch(endpoint, { cache: 'no-store' });
    if (!isStaticAsset(response)) {
      throw new Error(`${response.status} ${response.statusText}`);
    }
    return readAssemblyPlan(await response.json());
  }

  private resolveApiEndpoint(url: string): string {
    const asset = parseFigureUrl(url);
    if (asset) {
      return `http://localhost:4500/api/v1/models/${encodeURIComponent(asset.figureId)}/assembly`;
    }
    if (API_ASSEMBLY_URL_PATTERN.test(url)) {
      return url;
    }
    throw new Error(`Invalid assembly plan URL: ${url}`);
  }
}
