import {
  Component,
  DestroyRef,
  DoCheck,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { I18nService } from '@ibid/services';
import { PapikapiSensoryFeedbackAdapter } from '@ui/interaction/papikapi-sensory-feedback.adapter';
import { BehaviourDomainId } from '@domain/models/behaviour-domain';
import { ChildProfile } from '@domain/models/child-profile';
import { CatalogueFigure } from '@domain/models/catalogue-figure';
import { AlternativePick, AlternativesSheet, FigureCreationRequest } from '@domain/models/figure-creation';
import { RoutineTask } from '@domain/models/routine-task';
import { totalPoints } from '@domain/services/growth-engine';
import { ClassroomStore } from '@application/services/classroom-store';
import { CreationProgressService } from '@application/services/creation-progress.service';
import { DiaryStore } from '@application/services/diary-store';
import { DynamicFaviconService } from '@application/services/dynamic-favicon.service';
import { FigureProgressStore } from '@application/services/figure-progress-store';
import { RhythmStore } from '@application/services/rhythm-store';
import { RoutineProgressStore } from '@application/services/routine-progress-store';
import { HomeCreationService } from './home-creation.service';
import { registerHomeDevBridge } from './home-dev-bridge';
import { HomeStageService } from './home-stage.service';
import { HOME_PAGE_IMPORTS } from './home.page.imports';

@Component({
  selector: 'papikapi-home-page',
  standalone: true,
  providers: [HomeCreationService, HomeStageService],
  imports: [...HOME_PAGE_IMPORTS],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage implements DoCheck {
  protected readonly i18n = inject(I18nService);
  protected readonly store = inject(DiaryStore);
  protected readonly classroom = inject(ClassroomStore);
  protected readonly activeChild = computed(
    () =>
      this.classroom.children().find((c) => c.id === this.classroom.activeChildId()) ??
      this.classroom.children()[0]
  );
  private readonly sensory = inject(PapikapiSensoryFeedbackAdapter);
  private readonly rhythm = inject(RhythmStore);
  private readonly progress = inject(FigureProgressStore);
  private readonly creation = inject(CreationProgressService);
  private readonly modals = inject(HomeCreationService);
  private readonly stage = inject(HomeStageService);
  private readonly routineStore = inject(RoutineProgressStore);
  private readonly destroyRef = inject(DestroyRef);

  get celebration(): number | undefined {
    return this.stage.celebration;
  }

  protected readonly tasks = this.routineStore.tasks;
  protected readonly doneCount = this.routineStore.doneCount;
  protected readonly soundOn = this.sensory.soundEnabled;
  protected readonly modelPickerOpen = this.modals.modelPickerOpen;
  protected readonly gateOpen = this.modals.gateOpen;
  protected readonly promptOpen = this.modals.promptOpen;
  protected readonly voiceDiaryOpen = this.modals.voiceDiaryOpen;
  protected readonly activeCreation = this.modals.activeCreation;
  protected readonly alternativesModalData = this.modals.alternativesModalData;

  protected readonly currentModelId = this.stage.currentModelId;
  protected readonly modelVersion = this.stage.modelVersion;
  protected readonly figureSource = this.stage.figureSource;
  protected readonly figureModel = this.stage.figureModel;
  protected readonly currentPdfUrl = this.stage.currentPdfUrl;
  protected readonly unassignedCredits = this.stage.unassignedCredits;
  protected readonly consolidatingProgress = this.stage.consolidatingProgress;
  protected readonly consolidatingDashOffset = this.stage.consolidatingDashOffset;
  protected readonly creditPips = this.stage.creditPips;
  protected readonly pieceTotalByFigure = this.stage.pieceTotalByFigure;
  protected readonly builtPieces = this.stage.builtPieces;
  protected readonly overridePieces = this.stage.overridePieces;
  protected readonly earnedPieces = this.stage.earnedPieces;
  protected readonly shelves = this.stage.shelves;
  readonly isCurrentComplete = this.stage.isCurrentComplete;
  readonly isCurrentMounted = this.stage.isCurrentMounted;
  readonly activePieces = this.stage.activePieces;
  readonly figurePipsTotal = this.stage.figurePipsTotal;
  readonly figurePipsFilled = this.stage.figurePipsFilled;

  testPoints = 0;
  testPieces = -1;
  routineDoneCount = 0;
  private previousTestPoints = 0;
  private previousTestPieces = -1;
  private previousRoutineCount = -1;

  constructor() {
    inject(DynamicFaviconService);
    void this.store.load();
    void this.creation.fetchCatalogue().then((figures) => {
      if (figures.length > 0) this.progress.registerCustomFigures(figures.map((f) => f.id));
    });
    const unregisterBridge = registerHomeDevBridge({
      currentModelId: () => this.currentModelId(),
      addPoints: (points, domain) => this.addPoints(points, domain),
      progress: this.progress,
      rhythm: this.rhythm,
      store: this.store,
      builtPieces: this.builtPieces,
      overridePieces: this.overridePieces,
      home: this,
    });
    this.destroyRef.onDestroy(() => unregisterBridge());
    effect(() => {
      const pts = totalPoints(this.store.tree().branches);
      untracked(() => {
        this.testPoints = pts;
        this.previousTestPoints = pts;
        this.progress.syncTotalPoints(pts);
      });
    });
    effect(() => {
      const count = this.doneCount();
      untracked(() => {
        this.routineDoneCount = count;
        this.previousRoutineCount = count;
      });
    });
  }

  protected defaultPiecesFor = (figureId: string): number => this.stage.defaultPiecesFor(figureId);

  ngDoCheck(): void {
    if (this.testPoints !== this.previousTestPoints) {
      const diff = Number(this.testPoints) - this.previousTestPoints;
      this.previousTestPoints = Number(this.testPoints);
      if (diff !== 0) void this.addPoints(diff);
      this.progress.syncTotalPoints(Number(this.testPoints));
    }
    if (this.testPieces !== this.previousTestPieces) {
      this.previousTestPieces = Number(this.testPieces);
      this.overridePieces.set(Number(this.testPieces));
    }
    if (this.routineDoneCount !== this.previousRoutineCount) {
      this.previousRoutineCount = Number(this.routineDoneCount);
      const target = Math.max(0, Math.min(this.tasks().length, Number(this.routineDoneCount)));
      for (const [idx, task] of this.tasks().entries()) {
        if (idx < target && task.status !== 'done') this.routineStore.completeTask(task.id);
        else if (idx >= target && task.status === 'done') this.routineStore.toggleTask(task.id);
      }
    }
  }

  async addPoints(points = 5, domain: BehaviourDomainId = 'comportamento'): Promise<void> {
    const nextTotal = await this.stage.addPoints(this.testPoints || 0, points, domain);
    this.testPoints = nextTotal;
    this.previousTestPoints = nextTotal;
  }

  protected onStageReady = (pieceCount: number): void => this.stage.onStageReady(pieceCount);
  protected onStageFailed = (): void => this.stage.onStageFailed();
  protected onStageSettled = (pieces: number): void => this.stage.onStageSettled(pieces);
  protected onCreditBarClicked = (): void => this.stage.onCreditBarClicked();
  protected onAllocatePoint = (figureId: string): void => this.stage.onAllocatePoint(figureId);
  protected onReclaimPoint = (figureId: string): void => this.stage.onReclaimPoint(figureId);
  protected onRemoveTrophy = (figureId: string): void => this.progress.removeFigureFromShelf(figureId);
  protected onFigureChosen = (figureId: string): void => this.stage.onFigureChosen(figureId);
  protected openPdf = (event?: MouseEvent): Promise<void> => this.stage.openPdf(event);

  protected onModelSelected(figureId: string): void {
    this.stage.onModelSelected(figureId);
    this.modals.closeModelPicker();
  }

  protected openModelPicker = (): void => this.modals.openModelPicker();
  protected closeModelPicker = (): void => this.modals.closeModelPicker();
  protected onModelEditRequested = (fig: CatalogueFigure): void => this.modals.onModelEditRequested(fig);
  protected requestPromptAccess = (): void => this.modals.requestPromptAccess();
  protected requestDiaryAccess = (): void => this.modals.requestDiaryAccess();
  protected closeGate = (): void => this.modals.closeGate();
  protected onGateUnlocked = (): void => this.modals.onGateUnlocked();
  protected closePrompt = (): void => this.modals.closePrompt();
  protected openVoiceDiary = (): void => this.modals.openVoiceDiary();
  protected closeVoiceDiary = (): void => this.modals.closeVoiceDiary();
  protected onModelCreated = (c: FigureCreationRequest): void => this.modals.onModelCreated(c);
  protected onAlternativesReady = (d: AlternativesSheet): void => this.modals.onAlternativesReady(d);
  protected onAlternativePicked = (e: AlternativePick): void => this.modals.onAlternativePicked(e);
  protected closeAlternativesModal = (): void => this.modals.closeAlternativesModal();
  protected cancelCreation = (): void => this.modals.cancelCreation();
  protected onVoiceDiaryCompleted = (): void => this.stage.resetForNewFigure();

  protected onCreationCompleted(figureId: string): void {
    this.stage.resetForNewFigure();
    this.progress.select(figureId, { allowCustom: true, forceReload: true });
    this.modals.completeCreation(figureId);
  }

  protected toggleSound = (): void => this.sensory.toggleSound();
  protected onChildSelected = (child: ChildProfile): void => this.classroom.selectChild(child.id);
  protected onTaskClicked = (task: RoutineTask): void => this.routineStore.toggleTask(task.id);
  protected trophyLabel = (state: string): string => this.i18n.translate(`childTrophy_${state}`);
  protected taskLabel = (task: RoutineTask): string => this.i18n.translate(`childTask_${task.status}`);
}
