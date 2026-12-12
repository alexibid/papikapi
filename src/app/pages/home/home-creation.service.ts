import { Injectable, inject, signal } from '@angular/core';
import { FigureDisplayNames } from '@ibid/utils';
import { CreationProgressService } from '@application/services/creation-progress.service';
import { CreditsService } from '@application/services/credits.service';
import { FigureDriveSyncService } from '@application/services/figure-drive-sync.service';
import { CatalogueFigure } from '@domain/models/catalogue-figure';
import { AlternativePick, AlternativesSheet, FigureCreationRequest } from '@domain/models/figure-creation';

export interface ActiveCreationState {
  readonly figureId: string;
  readonly displayName: FigureDisplayNames;
  readonly prompt: string;
  readonly images: readonly string[];
  readonly phase?: 'alternatives' | 'mesh';
  readonly pick?: number;
}

@Injectable()
export class HomeCreationService {
  private readonly creation = inject(CreationProgressService);
  private readonly credits = inject(CreditsService);
  private readonly figureDriveSync = inject(FigureDriveSyncService);

  readonly modelPickerOpen = signal(false);
  readonly gateOpen = signal(false);
  private readonly gateTarget = signal<'prompt' | 'diary' | null>(null);
  readonly promptOpen = signal(false);
  readonly voiceDiaryOpen = signal(false);
  readonly activeCreation = signal<ActiveCreationState | null>(null);
  readonly alternativesModalData = signal<AlternativesSheet | null>(null);

  openModelPicker(): void {
    this.modelPickerOpen.set(true);
  }

  closeModelPicker(): void {
    this.modelPickerOpen.set(false);
  }

  onModelEditRequested(figure: CatalogueFigure): void {
    this.modelPickerOpen.set(false);
    this.alternativesModalData.set({
      figureId: figure.id,
      displayName: figure.displayName,
      sheetUrl: this.creation.sheetUrl(figure.id),
    });
  }

  requestPromptAccess(): void {
    this.gateTarget.set('prompt');
    this.gateOpen.set(true);
  }

  requestDiaryAccess(): void {
    this.gateTarget.set('diary');
    this.gateOpen.set(true);
  }

  closeGate(): void {
    this.gateOpen.set(false);
    this.gateTarget.set(null);
  }

  onGateUnlocked(): void {
    const target = this.gateTarget();
    this.gateOpen.set(false);
    this.gateTarget.set(null);
    if (target === 'diary') {
      this.openVoiceDiary();
    } else {
      this.promptOpen.set(true);
    }
  }

  closePrompt(): void {
    this.promptOpen.set(false);
  }

  openVoiceDiary(): void {
    this.voiceDiaryOpen.set(true);
  }

  closeVoiceDiary(): void {
    this.voiceDiaryOpen.set(false);
  }

  onModelCreated(creation: FigureCreationRequest): void {
    this.closePrompt();
    this.activeCreation.set({
      figureId: creation.figureId,
      displayName: creation.displayName,
      prompt: creation.prompt,
      images: creation.images,
      phase: 'alternatives',
    });
  }

  onAlternativesReady(data: AlternativesSheet): void {
    this.activeCreation.set(null);
    this.alternativesModalData.set(data);
  }

  onAlternativePicked(event: AlternativePick): void {
    this.alternativesModalData.set(null);
    this.activeCreation.set({
      figureId: event.figureId,
      displayName: event.displayName,
      prompt: '',
      images: [],
      phase: 'mesh',
      pick: event.pick,
    });
  }

  closeAlternativesModal(): void {
    this.alternativesModalData.set(null);
  }

  completeCreation(figureId: string): void {
    const created = this.activeCreation();
    this.activeCreation.set(null);
    void this.figureDriveSync.queueAndSyncFigure(figureId, created?.displayName);
    void this.credits.refreshBalance();
  }

  cancelCreation(): void {
    this.activeCreation.set(null);
  }
}
