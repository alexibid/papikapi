import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  BadgeComponent,
  ButtonComponent,
  CardComponent,
  DividerComponent,
  FocusStateDirective,
  HandDrawnDirective,
  TactileDirective,
} from 'ibid-ui';
import { I18nService } from '@ibid/services';
import { GOOGLE_PLAY_PACKAGE_NAME } from '@application/config/credits-api.config';
import { figureAssemblyUrl, figureModelUrl } from '@application/config/figures';
import { FigureAssetsService } from '@application/services/figure-assets.service';
import {
  DEFAULT_FIGURE_ID,
  DEFAULT_FIGURE_PIECES,
  SHIPPED_FIGURE_PIECE_COUNTS,
} from '@domain/data/shipped-figures';
import {
  CatalogueFigure,
  figurePreviewImage,
  localizedName,
} from '@domain/models/catalogue-figure';
import { AssemblyStageComponent } from '@ui/organisms/assembly-stage/assembly-stage';

const SAMPLE_LIMIT = 8;

@Component({
  selector: 'papikapi-showcase-page',
  standalone: true,
  imports: [
    AssemblyStageComponent,
    BadgeComponent,
    ButtonComponent,
    CardComponent,
    DividerComponent,
    FocusStateDirective,
    HandDrawnDirective,
    RouterLink,
    TactileDirective,
  ],
  templateUrl: './showcase.page.html',
  styleUrl: './showcase.page.scss',
})
export class ShowcasePage implements OnInit {
  protected readonly i18n = inject(I18nService);
  private readonly assets = inject(FigureAssetsService);
  private readonly playPackageName = inject(GOOGLE_PLAY_PACKAGE_NAME);

  protected readonly playStoreUrl = `https://play.google.com/store/apps/details?id=${encodeURIComponent(this.playPackageName)}`;
  protected readonly figures = signal<readonly CatalogueFigure[]>([]);
  protected readonly loadingCatalogue = signal(true);
  protected readonly catalogueError = signal<string | null>(null);
  protected readonly selectedFigureId = signal(DEFAULT_FIGURE_ID);
  protected readonly stageError = signal<string | null>(null);

  protected readonly figureSource = computed(() =>
    figureAssemblyUrl(this.selectedFigureId())
  );

  protected readonly figureModel = computed(() =>
    figureModelUrl(this.selectedFigureId())
  );

  protected readonly selectedPieceCount = computed(
    () => SHIPPED_FIGURE_PIECE_COUNTS[this.selectedFigureId()] ?? DEFAULT_FIGURE_PIECES
  );

  protected readonly selectedFigureName = computed(() => {
    const id = this.selectedFigureId();
    const match = this.figures().find((figure) => figure.id === id);
    return match ? localizedName(match.displayName, this.i18n.currentLang()) : id;
  });

  ngOnInit(): void {
    void this.loadSampleFigures();
  }

  protected selectFigure(figureId: string): void {
    this.stageError.set(null);
    this.selectedFigureId.set(figureId);
  }

  protected onStageReady(): void {
    this.stageError.set(null);
  }

  protected onStageFailed(reason: string): void {
    this.stageError.set(reason || this.i18n.translate('showcaseStageError'));
  }

  protected figureLabel(figure: CatalogueFigure): string {
    return localizedName(figure.displayName, this.i18n.currentLang());
  }

  protected piecesLabel(figureId: string): string {
    const count = SHIPPED_FIGURE_PIECE_COUNTS[figureId] ?? DEFAULT_FIGURE_PIECES;
    return this.i18n.translate('showcasePiecesCount').replace('{{count}}', String(count));
  }

  protected previewUrl(figure: CatalogueFigure): string | null {
    const image = figurePreviewImage(figure);
    return image ? this.assets.directUrl(figure.id, image) : null;
  }

  private async loadSampleFigures(): Promise<void> {
    this.loadingCatalogue.set(true);
    this.catalogueError.set(null);
    try {
      const catalogue = await this.assets.catalogueFigures();
      const sample = catalogue.slice(0, SAMPLE_LIMIT);
      this.figures.set(sample);
      if (sample.length > 0 && !sample.some((figure) => figure.id === this.selectedFigureId())) {
        this.selectedFigureId.set(sample[0].id);
      }
    } catch (error) {
      this.catalogueError.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.loadingCatalogue.set(false);
    }
  }
}
