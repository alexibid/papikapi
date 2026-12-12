import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { I18N_CONFIG_TOKEN } from '@ibid/services';
import { PAPIKAPI_I18N_CONFIG } from '../../i18n.config';
import { HomePage } from './home.page';
import { AssemblyPlanService } from '@application/services/assembly-plan.service';
import { FINAL_MODEL_LOADER } from '@ui/organisms/assembly-stage/final-model-loader';
import { RENDERER_FACTORY } from '@ui/organisms/assembly-stage/renderer-factory';
import { FigureProgressStore } from '@application/services/figure-progress-store';
import { DEFAULT_FIGURE_ID } from '@domain/data/shipped-figures';
import { CreationProgressService } from '@application/services/creation-progress.service';
import { FigureDriveSyncService } from '@application/services/figure-drive-sync.service';
import { creationProgressStub } from '../../testing/creation-progress.stub';

const stubRenderer = {
  setPixelRatio: vi.fn(),
  setSize: vi.fn(),
  render: vi.fn(),
  dispose: vi.fn(),
};

describe('HomePage model selection and prompt flow', () => {
  const figureDriveSync = { queueAndSyncFigure: vi.fn().mockResolvedValue(undefined) };
  let fixture: ComponentFixture<HomePage>;
  let component: HomePage;
  let store: FigureProgressStore;

  beforeEach(async () => {
    localStorage.clear();
    figureDriveSync.queueAndSyncFigure.mockClear();
    await TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        provideRouter([]),
        { provide: I18N_CONFIG_TOKEN, useValue: PAPIKAPI_I18N_CONFIG },
        { provide: AssemblyPlanService, useValue: { load: vi.fn().mockRejectedValue(new Error('offline')) } },
        { provide: RENDERER_FACTORY, useValue: () => stubRenderer },
        { provide: CreationProgressService, useValue: creationProgressStub },
        { provide: FigureDriveSyncService, useValue: figureDriveSync },
        { provide: FINAL_MODEL_LOADER, useValue: () => Promise.reject(new Error('offline')) },
      ],
    }).compileComponents();

    store = TestBed.inject(FigureProgressStore);
    fixture = TestBed.createComponent(HomePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders buttons to choose model, view PDF, and view creation prompt', () => {
    const el = fixture.nativeElement as HTMLElement;
    const buttons = el.querySelectorAll('.papikapi-child__tool-btn');

    expect(buttons.length).toBe(3);
    expect(buttons[0].getAttribute('aria-label')).toBe('Escolher modelo');
    expect(buttons[1].getAttribute('aria-label')).toBe('Ver molde (PDF)');
    expect(buttons[1].getAttribute('href')).toContain('/figures/');
    expect(buttons[1].getAttribute('href')).toContain('/sheets.pdf');
    expect(buttons[2].getAttribute('aria-label')).toBe('Prompt do modelo');
  });

  it('hides stage tools when a model creation is active', () => {
    component['activeCreation'].set({
      figureId: 'k7f2p9qx',
      displayName: { pt: 'Gato', en: 'Cat' },
      prompt: 'a cat',
      images: [],
      phase: 'alternatives',
    });
    fixture.detectChanges();

    const tools = fixture.nativeElement.querySelector('.papikapi-child__stage-tools');
    expect(tools).toBeNull();
  });

  it('opens PDF in new tab when openPdf is triggered', async () => {
    const windowSpy = vi.spyOn(window, 'open').mockImplementation(() => null);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 200 }));
    await component['openPdf']();
    expect(windowSpy).toHaveBeenCalledWith(expect.stringContaining('/sheets.pdf'), '_blank');
    fetchSpy.mockRestore();
    windowSpy.mockRestore();
  });

  it('opens and closes the model picker modal', () => {
    expect(component['modelPickerOpen']()).toBe(false);

    component['openModelPicker']();
    fixture.detectChanges();
    expect(component['modelPickerOpen']()).toBe(true);

    const picker = fixture.nativeElement.querySelector('papikapi-model-picker-modal');
    expect(picker).not.toBeNull();

    component['closeModelPicker']();
    fixture.detectChanges();
    expect(component['modelPickerOpen']()).toBe(false);
  });

  it('switches current figure when a model is selected', () => {
    component['onModelSelected']('cheetah');

    expect(store.progress().currentId).toBe('cheetah');
    expect(component['modelPickerOpen']()).toBe(false);
  });

  it('protects prompt modal behind parental gate', () => {
    expect(component['gateOpen']()).toBe(false);
    expect(component['promptOpen']()).toBe(false);

    component['requestPromptAccess']();
    fixture.detectChanges();

    expect(component['gateOpen']()).toBe(true);
    expect(component['promptOpen']()).toBe(false);

    component['onGateUnlocked']();
    fixture.detectChanges();

    expect(component['gateOpen']()).toBe(false);
    expect(component['promptOpen']()).toBe(true);

    const promptModal = fixture.nativeElement.querySelector('papikapi-model-prompt-modal');
    expect(promptModal).not.toBeNull();

    component['closePrompt']();
    fixture.detectChanges();
    expect(component['promptOpen']()).toBe(false);
  });

  it('protects voice diary modal behind parental gate', () => {
    expect(component['gateOpen']()).toBe(false);
    expect(component['voiceDiaryOpen']()).toBe(false);

    component['requestDiaryAccess']();
    fixture.detectChanges();

    expect(component['gateOpen']()).toBe(true);
    expect(component['voiceDiaryOpen']()).toBe(false);

    component['onGateUnlocked']();
    fixture.detectChanges();

    expect(component['gateOpen']()).toBe(false);
    expect(component['voiceDiaryOpen']()).toBe(true);

    const diaryModal = fixture.nativeElement.querySelector('papikapi-voice-diary-modal');
    expect(diaryModal).not.toBeNull();

    component['closeVoiceDiary']();
    fixture.detectChanges();
    expect(component['voiceDiaryOpen']()).toBe(false);
  });

  it('activates floating creation loader when onModelCreated is called and selects model on completion', () => {
    expect(component['activeCreation']()).toBeNull();

    component['onModelCreated']({
      figureId: 'k7f2p9qx',
      displayName: { pt: 'Gato Darth', en: 'Cat Darth' },
      prompt: 'a tuxedo cat',
      images: [],
    });
    fixture.detectChanges();

    expect(component['activeCreation']()).not.toBeNull();
    expect(component['activeCreation']()?.figureId).toBe('k7f2p9qx');

    const loader = fixture.nativeElement.querySelector('papikapi-model-creation-loader');
    expect(loader).not.toBeNull();

    component['onCreationCompleted']('k7f2p9qx');
    fixture.detectChanges();

    expect(component['activeCreation']()).toBeNull();
    expect(store.progress().currentId).toBe('k7f2p9qx');
    expect(figureDriveSync.queueAndSyncFigure).toHaveBeenCalledWith('k7f2p9qx', {
      pt: 'Gato Darth',
      en: 'Cat Darth',
    });

    // Test alternatives ready and picking flow
    component['onAlternativesReady']({
      figureId: 'k7f2p9qx',
      displayName: { pt: 'Gato Darth', en: 'Cat Darth' },
      sheetUrl: 'http://localhost:4502/api/creator/sheet?id=k7f2p9qx',
    });
    fixture.detectChanges();
    expect(component['alternativesModalData']()).not.toBeNull();
    const altModal = fixture.nativeElement.querySelector('papikapi-model-alternatives-modal');
    expect(altModal).not.toBeNull();

    component['onAlternativePicked']({ figureId: 'k7f2p9qx', displayName: { pt: 'Gato Darth', en: 'Cat Darth' }, pick: 4 });
    fixture.detectChanges();
    expect(component['alternativesModalData']()).toBeNull();
    expect(component['activeCreation']()?.phase).toBe('mesh');
    expect(component['activeCreation']()?.pick).toBe(4);

    component['closeAlternativesModal']();
    expect(component['alternativesModalData']()).toBeNull();

    // Test cancelCreation
    component['onModelCreated']({
      figureId: 'm3x8q1za',
      displayName: { pt: 'Teste', en: 'Test' },
      prompt: 'test',
      images: [],
    });
    expect(component['activeCreation']()).not.toBeNull();
    component['cancelCreation']();
    expect(component['activeCreation']()).toBeNull();
  });

  it('opens alternatives modal when model edit is requested from picker', () => {
    component['openModelPicker']();
    expect(component['modelPickerOpen']()).toBe(true);

    component['onModelEditRequested']({ id: 'darth', displayName: { pt: 'Darth', en: 'Darth' } });
    fixture.detectChanges();

    expect(component['modelPickerOpen']()).toBe(false);
    expect(component['alternativesModalData']()).toEqual({
      figureId: 'darth',
      displayName: { pt: 'Darth', en: 'Darth' },
      sheetUrl: expect.stringContaining('/api/creator/sheet?id=darth'),
    });

    const altModal = fixture.nativeElement.querySelector('papikapi-model-alternatives-modal');
    expect(altModal).not.toBeNull();
  });

  it('updates modelVersion and figure URLs when creation completes', () => {
    const initialVersion = component['modelVersion']();
    const initialSource = component['figureSource']();

    component['onCreationCompleted'](DEFAULT_FIGURE_ID);

    expect(component['modelVersion']()).toBeGreaterThanOrEqual(initialVersion);
    expect(component['figureSource']()).toContain(`?v=${component['modelVersion']()}`);
    expect(component['figureModel']()).toContain(`?v=${component['modelVersion']()}`);
    expect(initialSource).toContain(`?v=${initialVersion}`);
    expect(figureDriveSync.queueAndSyncFigure).toHaveBeenCalledWith(DEFAULT_FIGURE_ID, undefined);
  });

  it('removes shelf header and renders no visible text in the shelf', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.papikapi-child__shelf-header')).toBeNull();
    expect(el.querySelector('.papikapi-child__shelf-track')).toBeNull();
    const shelf = el.querySelector('.papikapi-child__shelf');
    expect(shelf?.textContent?.trim()).toBe('');
  });

  it('toggles task status when task card is clicked', () => {
    const el = fixture.nativeElement as HTMLElement;
    const taskCards = el.querySelectorAll('papikapi-task-card');
    expect(taskCards.length).toBeGreaterThan(0);

    const initialDone = component['doneCount']();
    (taskCards[2] as HTMLElement).click();
    fixture.detectChanges();

    expect(component['doneCount']()).not.toBe(initialDone);
  });

  it('marks isCurrentComplete true when built pieces reach total or figure is mounted', () => {
    expect(component.isCurrentComplete()).toBe(false);

    // Set test pieces to total pieces for the figure (35 for t-rex)
    component.testPieces = 35;
    fixture.detectChanges();
    expect(component.isCurrentComplete()).toBe(true);
  });
});
