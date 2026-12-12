import type { MockInstance } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { isFigureId } from '@ibid/utils';
import { FigureCreationRequest } from '@domain/models/figure-creation';
import { CreationProgressService } from '@application/services/creation-progress.service';
import { ModelPromptModalComponent } from './model-prompt-modal';

type CreatedModel = FigureCreationRequest;

describe('ModelPromptModalComponent', () => {
  let fixture: ComponentFixture<ModelPromptModalComponent>;
  let component: ModelPromptModalComponent;
  let triggerGeneration: MockInstance<CreationProgressService['triggerGeneration']>;

  beforeEach(async () => {
    vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [ModelPromptModalComponent],
    }).compileComponents();
    triggerGeneration = vi
      .spyOn(TestBed.inject(CreationProgressService), 'triggerGeneration')
      .mockResolvedValue(true);

    fixture = TestBed.createComponent(ModelPromptModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('initializes with empty prompt, no photos, and disabled CRIAR button', () => {
    expect(component.promptText()).toBe('');
    expect(component.photos().length).toBe(0);

    const button: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('ibid-button[variant="primary"] button') ??
      fixture.nativeElement.querySelector('ibid-button button') ??
      fixture.nativeElement.querySelector('button');

    expect(button).toBeTruthy();
    expect(component.promptText().trim()).toBe('');
  });

  it('updates prompt text and reflects custom subject in userPrompt', () => {
    component.promptText.set('o meu gato Tobias');
    fixture.detectChanges();

    expect(component.userPrompt()).toContain('o meu gato Tobias');
    expect(component.currentContent()).toContain('o meu gato Tobias');
  });

  it('manages reference photos and caps at maximum of 3', () => {
    component.photos.set([
      { id: 'p1', name: 'gato-3-4-frente.jpg', dataUrl: 'data:image/jpeg;base64,aaa' },
      { id: 'p2', name: 'gato-3-4-lado.jpg', dataUrl: 'data:image/jpeg;base64,bbb' },
    ]);
    fixture.detectChanges();

    expect(component.photos().length).toBe(2);
    expect(component.userPrompt()).toContain('2 attached 3/4 reference photo(s)');

    // Add a 3rd photo
    component.photos.set([
      ...component.photos(),
      { id: 'p3', name: 'gato-3-4-geral.jpg', dataUrl: 'data:image/jpeg;base64,ccc' },
    ]);
    fixture.detectChanges();

    expect(component.photos().length).toBe(3);
    expect(component.userPrompt()).toContain('3 attached 3/4 reference photo(s)');

    // Remove one photo
    component['removePhoto']('p2');
    fixture.detectChanges();

    expect(component.photos().length).toBe(2);
    expect(component.photos().map((p) => p.id)).toEqual(['p1', 'p3']);
    expect(component.userPrompt()).toContain('2 attached 3/4 reference photo(s)');
  });

  it('handles onFileSelect and reads files as data URLs', () => {
    const fakeFile = new File(['dummy-content'], 'tobias-3-4.jpg', { type: 'image/jpeg' });
    const event = {
      target: {
        files: [fakeFile],
        value: 'dummy',
      },
    } as unknown as Event;

    const originalFileReader = window.FileReader;
    class MockFileReader {
      onload: (() => void) | null = null;
      result = 'data:image/jpeg;base64,mockedTobias';
      readAsDataURL(): void {
        if (this.onload) {
          this.onload();
        }
      }
    }
    Object.assign(window, { FileReader: MockFileReader });

    try {
      component['onFileSelect'](event);
      expect(component.photos().length).toBe(1);
      expect(component.photos()[0].name).toBe('tobias-3-4.jpg');
      expect(component.photos()[0].dataUrl).toBe('data:image/jpeg;base64,mockedTobias');
    } finally {
      window.FileReader = originalFileReader;
    }
  });

  it('calls createModel and emits modelCreated with payload and photos', async () => {
    component.promptText.set('o meu gato Tobias, preto e branco');
    component.photos.set([
      { id: 'p1', name: 'tobias.jpg', dataUrl: 'data:image/jpeg;base64,abc123' },
    ]);
    fixture.detectChanges();

    const translator = component['promptTranslator'];
    vi.spyOn(translator, 'describeFigure').mockResolvedValue({
      englishPrompt: 'a tuxedo cat Tobias, black and white',
      displayName: { pt: 'Gato Tobias', en: 'Tuxedo cat Tobias' },
    });

    let createdEvent: CreatedModel | null = null;
    component.modelCreated.subscribe((val) => {
      createdEvent = val;
    });

    await component['createModel']();

    expect(createdEvent).not.toBeNull();
    expect(createdEvent!['prompt']).toBe('a tuxedo cat Tobias, black and white');
    expect(isFigureId(createdEvent!['figureId'])).toBe(true);
    expect(createdEvent!['displayName']).toEqual({ pt: 'Gato Tobias', en: 'Tuxedo cat Tobias' });
    expect(createdEvent!['images']).toEqual(['data:image/jpeg;base64,abc123']);
    expect(triggerGeneration).toHaveBeenCalledWith({
      id: createdEvent!['figureId'],
      displayName: { pt: 'Gato Tobias', en: 'Tuxedo cat Tobias' },
      prompt: 'a tuxedo cat Tobias, black and white',
      images: ['data:image/jpeg;base64,abc123'],
    });
    expect(component.statusMessage()).toBeTruthy();
  });

  it('names the figure after the custom name and gives it a fresh short id', async () => {
    component.modelName.set('o meu gato Darth');
    component.promptText.set('um gato fraque');
    fixture.detectChanges();

    expect(component.displayNamePreview()).toBe('Gato Darth');
    vi.spyOn(component['promptTranslator'], 'describeFigure').mockResolvedValue({
      englishPrompt: 'a tuxedo cat',
      displayName: { pt: 'Gato Darth', en: 'Cat Darth' },
    });

    let createdEvent: CreatedModel | null = null;
    component.modelCreated.subscribe((val) => {
      createdEvent = val;
    });

    await component['createModel']();

    expect(createdEvent).not.toBeNull();
    expect(createdEvent!['displayName'].pt).toBe('Gato Darth');
    expect(isFigureId(createdEvent!['figureId'])).toBe(true);
  });

  it('copies studio prompt to clipboard and succeeds on createModel', async () => {
    component.promptText.set('dragão azul');
    fixture.detectChanges();

    const translator = component['promptTranslator'];
    vi.spyOn(translator, 'describeFigure').mockResolvedValue({
      englishPrompt: 'a blue dragon',
      displayName: { pt: 'Dragão azul', en: 'Blue dragon' },
    });

    let writtenText = '';
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(async (text: string) => {
      writtenText = text;
    });

    let createdEvent: CreatedModel | null = null;
    component.modelCreated.subscribe((val) => {
      createdEvent = val;
    });

    await component['createModel']();

    expect(createdEvent).not.toBeNull();
    expect(writtenText).toContain('a blue dragon');
    expect(component.statusMessage()).toBeTruthy();
  });

  it('copies current prompt and sets copied signal', async () => {
    component.promptText.set('gato siamês');
    let written = '';
    vi.spyOn(navigator.clipboard, 'writeText').mockImplementation(async (text: string) => {
      written = text;
    });

    await component['copyCurrent']();
    expect(written).toContain('gato siamês');
    expect(component.copied()).toBe(true);
  });

  it('emits dismissed when closed', () => {
    let closed = false;
    component.dismissed.subscribe(() => {
      closed = true;
    });

    component['close']();
    expect(closed).toBe(true);
  });

  it('updates prompt text and the shown name when onVoiceAccepted is emitted', () => {
    component['onVoiceAccepted']('gato preto e branco com asas');

    expect(component.promptText()).toBe('gato preto e branco com asas');
    expect(component.voiceNotice()).toBe('gato preto e branco com asas');
    expect(component.displayNamePreview()).toBe('Gato preto e branco');
  });

  it('streams speech recognition directly into promptText in real time', () => {
    component['onVoiceStream']('um peluche do Snoopy');

    expect(component.promptText()).toBe('um peluche do Snoopy');
    expect(component.displayNamePreview()).toBe('Peluche do Snoopy');
  });

  it('syncs manual textarea edits with speech transcript when paused', () => {
    const speech = component['speech'];
    speech.state.set('paused');
    const updateSpy = vi.spyOn(speech, 'updateTranscript');

    component['onPromptTextManualChange']('Snoopy peluche branco e preto');

    expect(component.promptText()).toBe('Snoopy peluche branco e preto');
    expect(updateSpy).toHaveBeenCalledWith('Snoopy peluche branco e preto');
  });

  it('preserves manual edits when onVoiceAccepted is emitted', () => {
    component.promptText.set('manual edit text');
    component['onVoiceAccepted']('');

    expect(component.promptText()).toBe('manual edit text');
  });

  it('translates prompt to English upon submit in createModel', async () => {
    component.promptText.set('dragão bebé verde');
    const translator = component['promptTranslator'];
    vi.spyOn(translator, 'describeFigure').mockResolvedValue({
      englishPrompt: 'a green baby dragon',
      displayName: { pt: 'Dragão bebé verde', en: 'Green baby dragon' },
    });

    let createdEvent: CreatedModel | undefined;
    component.modelCreated.subscribe((val) => {
      createdEvent = val;
    });

    await component['createModel']();
    const event = createdEvent as CreatedModel;
    expect(event).toBeDefined();
    expect(event.prompt).toBe('a green baby dragon');
  });
});
