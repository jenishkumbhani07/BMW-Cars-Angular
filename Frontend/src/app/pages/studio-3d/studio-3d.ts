import {
  AfterViewInit,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  OnInit,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ApiService } from '../../services/api.service';
import { AI_STYLE_PRESETS, AiAssistantService, StylePresetMatch } from '../../services/ai-assistant.service';
import { AuthService } from '../../services/auth.service';
import { EngineSoundService } from '../../services/engine-sound.service';
import { Model3dCacheService } from '../../services/model-3d-cache.service';
import { SettingsService } from '../../services/settings.service';
import {
  BMW_CALIPER_OPTIONS,
  BMW_PAINT_OPTIONS,
  BMW_WHEEL_OPTIONS,
  BmwCaliperOption,
  BmwPaintOption,
  BmwWheelOption,
  Car,
  formatINR,
  onCarImgError,
  resolveCarImage,
  resolveCarModel3dUrl,
} from '../../models/bmw.models';

type LightingPreset = 'cyber' | 'daylight' | 'msport';
type TintPreset = 'light' | 'medium' | 'dark';
type CameraViewPreset = 'exterior' | 'interior';

interface InteriorTrimOption {
  id: string;
  name: string;
  hex: string;
  accent: string;
}

const INTERIOR_TRIM_OPTIONS: InteriorTrimOption[] = [
  { id: 'black-merino', name: 'Black Merino', hex: '#1a1f28', accent: '#334155' },
  { id: 'cognac', name: 'Cognac', hex: '#9a5b32', accent: '#c07a45' },
  { id: 'silverstone', name: 'Silverstone', hex: '#d8dde3', accent: '#94a3b8' },
  { id: 'tartufo', name: 'Tartufo', hex: '#6e3f27', accent: '#8c5335' },
];

const DEFAULT_CAM_POS = new THREE.Vector3(5.45, 1.38, 5.15);
const DEFAULT_TARGET = new THREE.Vector3(0.45, 0.62, -0.48);
const FALLBACK_GLB_URL = '/models/bmw-m8.glb';

function createConcreteFloorTextures(): { map: THREE.CanvasTexture; roughnessMap: THREE.CanvasTexture } {
  const size = 1024;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const cCtx = colorCanvas.getContext('2d');

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext('2d');

  if (cCtx && rCtx) {
    // Base neutral concrete tone (multiplied with floorMat.color)
    cCtx.fillStyle = '#e8ecf0';
    cCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c8c8c8';
    rCtx.fillRect(0, 0, size, size);

    // Soft cloudy mineral mottling
    let seed = 42019;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 160; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rad = 40 + rand() * 140;
      const shade = 216 + Math.floor(rand() * 28);
      const alpha = 0.04 + rand() * 0.07;
      const g = cCtx.createRadialGradient(x, y, 4, x, y, rad);
      g.addColorStop(0, `rgba(${shade}, ${shade + 2}, ${shade + 5}, ${alpha})`);
      g.addColorStop(1, `rgba(${shade}, ${shade + 2}, ${shade + 5}, 0)`);
      cCtx.fillStyle = g;
      cCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);

      const rShade = 170 + Math.floor(rand() * 70);
      const rg = rCtx.createRadialGradient(x, y, 4, x, y, rad);
      rg.addColorStop(0, `rgba(${rShade}, ${rShade}, ${rShade}, 0.09)`);
      rg.addColorStop(1, `rgba(${rShade}, ${rShade}, ${rShade}, 0)`);
      rCtx.fillStyle = rg;
      rCtx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }

    // Fine mineral speckle
    for (let i = 0; i < 9000; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const v = 195 + Math.floor(rand() * 52);
      cCtx.fillStyle = `rgba(${v}, ${v + 1}, ${v + 3}, 0.11)`;
      cCtx.fillRect(x, y, 2, 2);
    }

    // Subtle architectural slab expansion seams
    cCtx.strokeStyle = 'rgba(130, 140, 154, 0.22)';
    cCtx.lineWidth = 2;
    cCtx.beginPath();
    cCtx.moveTo(0, 0);
    cCtx.lineTo(size, 0);
    cCtx.moveTo(0, size / 2);
    cCtx.lineTo(size, size / 2);
    cCtx.moveTo(0, 0);
    cCtx.lineTo(0, size);
    cCtx.moveTo(size / 2, 0);
    cCtx.lineTo(size / 2, size);
    cCtx.stroke();

    rCtx.strokeStyle = 'rgba(245, 245, 245, 0.55)';
    rCtx.lineWidth = 3;
    rCtx.strokeRect(0, 0, size, size);
    rCtx.beginPath();
    rCtx.moveTo(0, size / 2);
    rCtx.lineTo(size, size / 2);
    rCtx.moveTo(size / 2, 0);
    rCtx.lineTo(size / 2, size);
    rCtx.stroke();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(7, 7);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(7, 7);
  roughnessMap.anisotropy = 4;

  return { map, roughnessMap };
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);

    // Broad soft ambient occlusion oval
    const outer = ctx.createRadialGradient(256, 256, 40, 256, 256, 246);
    outer.addColorStop(0, 'rgba(6, 10, 18, 0.78)');
    outer.addColorStop(0.45, 'rgba(10, 15, 24, 0.52)');
    outer.addColorStop(0.75, 'rgba(15, 23, 36, 0.18)');
    outer.addColorStop(1, 'rgba(15, 23, 36, 0)');
    ctx.fillStyle = outer;
    ctx.fillRect(0, 0, w, h);

    // Tighter dense core directly under chassis & lower sills
    ctx.save();
    ctx.translate(256, 256);
    ctx.scale(0.84, 0.62);
    const core = ctx.createRadialGradient(0, 0, 20, 0, 0, 210);
    core.addColorStop(0, 'rgba(2, 4, 10, 0.88)');
    core.addColorStop(0.62, 'rgba(4, 8, 16, 0.54)');
    core.addColorStop(1, 'rgba(4, 8, 16, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(-220, -220, 440, 440);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  return tex;
}

const tokenizeName = (s: string): string =>
  String(s || '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/([a-zA-Z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([a-zA-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const BODY_EXCLUSION_RE =
  /\b(tire|tyre|tires|tyres|rubber|tread|toyo|tiresgum|glass|window|windows|wndow|wind|windshield|windscreen|glazing|panarama|panorama|trunkwind|light|lights|lamp|lamps|headlight|headlights|taillight|led|emiss|emissive|emisive|reflector|drl|optglass|opttrans|lens|interior|internal|internals|seat|seats|dash|steering|carpet|leather|belt|sal|pol|tonel|torpeda|potolok|dveri|doors|bottom|chrome|chome|grille|logo|badge|badges|emblem|emblema|mirror|mirrors|carbon|trim|trims|blacktrims|blacksiding|black shine|black refl|black bamper|frameblack|plastic|dullplastic|goldaccent|rim|rims|alloy|wheel|wheels|spoke|mag|caliper|calliper|brake|break|disc|discs|rotor|rotors|hub|plate|nomera|under|floor|exhaust|dno|engine|base material)\b/;

const BODY_MATCH_RE =
  /\b(carpaint|car paint|bodypaint|body paint|paint|lacquer|coat|metallic|white car|red car|blue car|silver car|black car|grey car|green car|whitecar|redcar|bluecar|silvercar|blackcar|greycar|greencar|kuzov|exterior|shell|hood|bonnet|kapot|fender|bumper|roof|trunk|spoiler|panel|body)\b/;

function detectArchetypeLabel(category?: string, modelName?: string): string {
  const c = (category || '').toLowerCase();
  const n = (modelName || '').toLowerCase();
  if (c.includes('suv') || c.includes('hybrid') || /\b(x1|x3|x5|x7|xm|ix)\b/.test(n)) {
    return 'X-Series SUV';
  }
  if (c.includes('m performance') || /\b(m2|m4|m8|coupe)\b/.test(n)) {
    return 'M Performance Coupe';
  }
  return 'Executive Sedan';
}

function disposeShowroomObject(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of list) materials.add(m);
    }
  });
  for (const m of materials) m.dispose();
  for (const g of geometries) g.dispose();
}

function getUvBounds(mesh: THREE.Mesh): {
  centerU: number;
  centerV: number;
  spanU: number;
  spanV: number;
} | null {
  const attr = mesh.geometry?.getAttribute('uv');
  if (!attr || attr.count === 0) return null;
  let minU = Infinity;
  let maxU = -Infinity;
  let minV = Infinity;
  let maxV = -Infinity;
  for (let i = 0; i < attr.count; i++) {
    const u = attr.getX(i);
    const v = attr.getY(i);
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  return {
    centerU: (minU + maxU) / 2,
    centerV: (minV + maxV) / 2,
    spanU: maxU - minU,
    spanV: maxV - minV,
  };
}

function includesAny(text: string, tokens: string[]): boolean {
  for (const tok of tokens) {
    if (text.includes(tok)) return true;
  }
  return false;
}

@Component({
  selector: 'app-studio-3d',
  imports: [FormsModule, RouterLink],
  templateUrl: './studio-3d.html',
  styleUrl: './studio-3d.css',
})
export class Studio3dPage implements OnInit, AfterViewInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly aiAssistant = inject(AiAssistantService);
  protected readonly auth = inject(AuthService);
  protected readonly sound = inject(EngineSoundService);
  private readonly modelCache = inject(Model3dCacheService);
  private readonly route = inject(ActivatedRoute);
  private readonly ngZone = inject(NgZone);
  protected readonly settings = inject(SettingsService);

  @ViewChild('canvasHost', { static: true }) private canvasHost!: ElementRef<HTMLDivElement>;

  protected readonly allCars = signal<Car[]>([]);
  protected readonly categoryFilter = signal('All');
  protected readonly selectedCarId = signal('');
  protected readonly loading = signal(true);

  protected readonly modelLoading = signal(false);
  protected readonly loadProgress = signal(0);
  protected readonly modelUnavailable = signal(false);
  protected readonly modelLoadError = signal('');
  protected readonly loadedFromCache = signal(false);
  protected readonly usingFallbackModel = signal(false);
  protected readonly activeModelLabel = signal('');
  protected readonly partStats = signal<{
    bodyCount: number;
    rimCount: number;
    caliperCount: number;
    glassCount: number;
    bodyFallback: boolean;
    rimFallback: boolean;
    caliperFallback: boolean;
    glassFallback: boolean;
  } | null>(null);

  protected readonly paints = BMW_PAINT_OPTIONS;
  protected readonly wheels = BMW_WHEEL_OPTIONS;
  protected readonly calipers = BMW_CALIPER_OPTIONS;
  protected readonly interiorTrims = INTERIOR_TRIM_OPTIONS;
  protected readonly aiStylePresets = AI_STYLE_PRESETS;
  protected aiStyleQuery = '';
  protected readonly appliedAiStyle = signal<StylePresetMatch | null>(null);

  protected readonly selectedPaint = signal<BmwPaintOption>(BMW_PAINT_OPTIONS[2]); // Marina Bay Blue
  protected readonly selectedWheel = signal<BmwWheelOption>(BMW_WHEEL_OPTIONS[1]); // M-Sport Double Spoke
  protected readonly selectedCaliper = signal<BmwCaliperOption>(BMW_CALIPER_OPTIONS[0]); // M Blue
  protected readonly selectedInterior = signal<InteriorTrimOption>(INTERIOR_TRIM_OPTIONS[0]); // Black Merino
  protected readonly windowTint = signal<TintPreset>('medium');
  protected readonly lightingPreset = signal<LightingPreset>('cyber');
  protected readonly autoRotate = signal(false);
  protected readonly showFloorGrid = signal(false);
  protected readonly headlightsOn = signal(false);
  protected readonly activeCameraView = signal<CameraViewPreset>('exterior');

  protected readonly categories = ['All', 'Sedan', 'SUV', 'M Performance', 'Electric', 'Hybrid'];

  protected readonly filteredCars = computed(() => {
    const f = this.categoryFilter();
    const list = this.allCars();
    return f === 'All' ? list : list.filter((c) => c.category === f);
  });

  protected readonly selectedCar = computed<Car | null>(() => {
    const id = this.selectedCarId();
    return this.allCars().find((c) => c._id === id) || this.allCars()[0] || null;
  });

  protected readonly selectedHas3d = computed(() => this.has3dModel(this.selectedCar()));

  protected readonly archetypeLabel = computed(() => {
    const car = this.selectedCar();
    return detectArchetypeLabel(car?.category, car?.modelName);
  });

  protected readonly soundProfile = computed(() => this.sound.getProfile(this.selectedCar()));
  protected readonly tintDisplayLabel = computed(() => {
    const t = this.windowTint();
    return t === 'light' ? 'Light' : t === 'dark' ? 'Dark Privacy' : 'Medium';
  });

  protected readonly extrasPrice = computed(
    () => this.selectedPaint().priceAdd + this.selectedWheel().priceAdd
  );

  protected readonly totalPrice = computed(() => {
    const base = this.selectedCar()?.price || 0;
    return base + this.extrasPrice();
  });

  protected readonly formatINR = formatINR;
  protected readonly resolveCarImage = resolveCarImage;
  protected readonly onCarImgError = onCarImgError;

  // Three.js references
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private renderer?: THREE.WebGLRenderer;
  private controls?: OrbitControls;
  private envRT?: THREE.WebGLRenderTarget;
  private carModel?: THREE.Group;
  private virtualCalipersGroup?: THREE.Group;
  private caliperMeshes: THREE.Mesh[] = [];
  private rimMeshes: Array<{ mesh: THREE.Mesh; slotIndex: number; isArray: boolean; isSecondary: boolean }> = [];

  // Dedicated live-customizable PBR materials (disposed on car switch; cached template materials stay untouched)
  private bodyPaintMaterial?: THREE.MeshPhysicalMaterial;
  private rimPrimaryMaterial?: THREE.MeshPhysicalMaterial;
  private rimSecondaryMaterial?: THREE.MeshPhysicalMaterial;
  private caliperMaterial?: THREE.MeshPhysicalMaterial;
  private glassMaterial?: THREE.MeshPhysicalMaterial;

  // Showroom props & lighting
  private showroomGroup?: THREE.Group;
  private gridHelper?: THREE.GridHelper;
  private glowRing?: THREE.Mesh;
  private floorMesh?: THREE.Mesh;
  private contactShadowMesh?: THREE.Mesh;
  private contactShadowTex?: THREE.CanvasTexture;
  private concreteMapTex?: THREE.CanvasTexture;
  private concreteRoughTex?: THREE.CanvasTexture;
  private wallMat?: THREE.MeshStandardMaterial;
  private ceilingMat?: THREE.MeshStandardMaterial;
  private baseboardMat?: THREE.MeshStandardMaterial;
  private glassWallMat?: THREE.MeshPhysicalMaterial;
  private mullionMat?: THREE.MeshStandardMaterial;
  private windowBackingMat?: THREE.MeshStandardMaterial;
  private ledStripMats: THREE.MeshStandardMaterial[] = [];
  private ambientLight?: THREE.AmbientLight;
  private hemiLight?: THREE.HemisphereLight;
  private keyLight?: THREE.DirectionalLight;
  private rimLeft?: THREE.DirectionalLight;
  private rimRight?: THREE.DirectionalLight;
  private headlightLeft?: THREE.SpotLight;
  private headlightRight?: THREE.SpotLight;
  private headlightTargetLeft?: THREE.Object3D;
  private headlightTargetRight?: THREE.Object3D;
  private floorMat?: THREE.MeshStandardMaterial;

  private resizeObserver?: ResizeObserver;
  private readonly loadedSceneMap = new Map<string, THREE.Group>();
  private rafId = 0;
  private destroyed = false;
  private sceneReady = false;
  private carsLoaded = false;
  private hasInitialFrame = false;
  private loadRequestId = 0;

  protected has3dModel(car: Car | null): boolean {
    return Boolean(car?.model3dUrl && car.model3dUrl.trim());
  }

  ngOnInit(): void {
    const presetCarId = this.route.snapshot.queryParamMap.get('carId');
    this.api.getCars().subscribe({
      next: (cars) => {
        const sorted = [...cars].sort((a, b) => a.price - b.price);
        this.allCars.set(sorted);
        if (presetCarId && sorted.some((c) => c._id === presetCarId)) {
          this.selectedCarId.set(presetCarId);
        } else {
          const flagship =
            sorted.find((c) => c.modelName.toLowerCase().includes('m8') && this.has3dModel(c)) ||
            sorted.find((c) => this.has3dModel(c)) ||
            sorted[0];
          if (flagship) this.selectedCarId.set(flagship._id);
        }
        this.loading.set(false);
        this.carsLoaded = true;
        if (this.sceneReady) {
          this.loadModelForSelectedCar();
        }
      },
      error: () => {
        this.loading.set(false);
        this.carsLoaded = true;
        if (this.sceneReady) {
          this.loadModelForSelectedCar();
        }
      },
    });
  }

  ngAfterViewInit(): void {
    this.initScene();
    this.applyLighting(this.lightingPreset());
    this.updateRendererSize();
    requestAnimationFrame(() => this.updateRendererSize());
    this.sceneReady = true;
    if (this.carsLoaded) {
      this.loadModelForSelectedCar();
    }
  }

  private updateRendererSize(): void {
    if (!this.renderer || !this.camera || !this.canvasHost?.nativeElement) return;
    const host = this.canvasHost.nativeElement;
    const w = host.clientWidth || window.innerWidth || 800;
    const h = host.clientHeight || 600;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.loadRequestId++;
    this.sound.stop();
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.controls?.dispose();

    this.clearCurrentCarModel();
    this.loadedSceneMap.clear();

    if (this.showroomGroup) disposeShowroomObject(this.showroomGroup);
    if (this.floorMesh) disposeShowroomObject(this.floorMesh);
    if (this.contactShadowMesh) disposeShowroomObject(this.contactShadowMesh);
    this.contactShadowTex?.dispose();
    this.concreteMapTex?.dispose();
    this.concreteRoughTex?.dispose();
    if (this.gridHelper) disposeShowroomObject(this.gridHelper);
    if (this.glowRing) disposeShowroomObject(this.glowRing);
    this.ledStripMats = [];
    this.envRT?.dispose();

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.forceContextLoss();
    }
  }

  private initScene(): void {
    const host = this.canvasHost.nativeElement;
    const width = host.clientWidth || 800;
    const height = host.clientHeight || 540;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdfe4ea);
    scene.fog = new THREE.Fog(0xdfe4ea, 12, 32);
    this.scene = scene;

    // DSLR-like 32° FOV gives realistic muscular automotive proportions
    const camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 80);
    camera.position.copy(DEFAULT_CAM_POS);
    this.camera = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);
    this.renderer = renderer;

    // Crisp showroom reflections: RoomEnvironment + overhead LED softbox strips baked into PMREM
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const stripGeo = new THREE.PlaneGeometry(10, 1.15);
    const stripMatEnv = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 3.7, 3.9), side: THREE.DoubleSide });
    const envStripPositions: Array<[number, number, number, number, number, number]> = [
      [-3.5, 5.4, 0, Math.PI / 2, 0, 0],
      [0, 5.4, 0, Math.PI / 2, 0, 0],
      [3.5, 5.4, 0, Math.PI / 2, 0, 0],
      [0, 2.8, -6.4, 0, 0, 0],
      [-6.8, 2.4, 0, 0, Math.PI / 2, 0],
    ];
    for (const [x, y, z, rx, ry, rz] of envStripPositions) {
      const panel = new THREE.Mesh(stripGeo, stripMatEnv);
      panel.position.set(x, y, z);
      panel.rotation.set(rx, ry, rz);
      roomEnv.add(panel);
    }
    this.envRT = pmrem.fromScene(roomEnv, 0.032);
    scene.environment = this.envRT.texture;
    scene.environmentIntensity = 1.3;
    stripGeo.dispose();
    stripMatEnv.dispose();
    roomEnv.dispose();
    pmrem.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.target.copy(this.computeHeroTarget(DEFAULT_TARGET.y));
    controls.minDistance = 3.1;
    controls.maxDistance = 11.2;
    controls.maxPolarAngle = Math.PI / 2 - 0.025;
    controls.autoRotate = this.autoRotate();
    controls.autoRotateSpeed = 1.0;
    this.controls = controls;

    // Balanced Architectural Studio Lighting Rig
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.16);
    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0xcfd8e3, 0.55);

    // Main high front-right 3/4 key light casting soft contact shadows
    this.keyLight = new THREE.DirectionalLight(0xfdfefe, 2.6);
    this.keyLight.position.set(6.5, 9.2, 6.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1.5;
    this.keyLight.shadow.camera.far = 26;
    this.keyLight.shadow.camera.left = -4.5;
    this.keyLight.shadow.camera.right = 4.5;
    this.keyLight.shadow.camera.top = 4.5;
    this.keyLight.shadow.camera.bottom = -4.5;
    this.keyLight.shadow.radius = 4;
    this.keyLight.shadow.bias = -0.00035;
    this.keyLight.shadow.normalBias = 0.022;

    // Cool soft behind-left rim light tracing roofline & rear fenders
    this.rimLeft = new THREE.DirectionalLight(0xdceeff, 1.85);
    this.rimLeft.position.set(-6.8, 3.8, -5.8);

    // Subtle behind-right contour fill
    this.rimRight = new THREE.DirectionalLight(0xeef3f8, 0.65);
    this.rimRight.position.set(6.5, 2.8, -5.5);

    scene.add(this.ambientLight, this.hemiLight, this.keyLight, this.rimLeft, this.rimRight);

    // Dual front headlight SpotLights (toggled via UI pill or Voice Control)
    this.headlightTargetLeft = new THREE.Object3D();
    this.headlightTargetRight = new THREE.Object3D();
    this.headlightTargetLeft.position.set(0.75, 0.05, 8.2);
    this.headlightTargetRight.position.set(-0.75, 0.05, 8.2);

    this.headlightLeft = new THREE.SpotLight(0xf5f9ff, 0, 14, Math.PI / 5.2, 0.55, 1.4);
    this.headlightLeft.position.set(0.72, 0.72, 2.05);
    this.headlightLeft.target = this.headlightTargetLeft;

    this.headlightRight = new THREE.SpotLight(0xf5f9ff, 0, 14, Math.PI / 5.2, 0.55, 1.4);
    this.headlightRight.position.set(-0.72, 0.72, 2.05);
    this.headlightRight.target = this.headlightTargetRight;

    scene.add(
      this.headlightLeft,
      this.headlightRight,
      this.headlightTargetLeft,
      this.headlightTargetRight
    );

    // Procedural polished light-grey concrete floor
    const { map: concreteMap, roughnessMap: concreteRough } = createConcreteFloorTextures();
    this.concreteMapTex = concreteMap;
    this.concreteRoughTex = concreteRough;

    this.floorMat = new THREE.MeshStandardMaterial({
      color: 0xcfd5dc,
      map: concreteMap,
      roughnessMap: concreteRough,
      metalness: 0.14,
      roughness: 0.3,
      envMapIntensity: 0.85,
    });
    this.floorMesh = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), this.floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    scene.add(this.floorMesh);

    // Procedural Architectural Glass Showroom Room (stays mounted; lighting presets recolor it)
    this.buildShowroomRoom(scene);

    // Grounded radial gradient Contact Shadow directly beneath tyres
    this.contactShadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    });
    this.contactShadowMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 3.2), shadowMat);
    this.contactShadowMesh.rotation.x = -Math.PI / 2;
    this.contactShadowMesh.position.y = 0.002;
    this.contactShadowMesh.visible = false;
    scene.add(this.contactShadowMesh);

    // Toggleable floor grid sitting cleanly over concrete floor
    this.gridHelper = new THREE.GridHelper(22, 28, 0x64748b, 0x94a3b8);
    this.gridHelper.position.y = 0.005;
    this.gridHelper.visible = this.showFloorGrid();
    const gridMat = this.gridHelper.material as THREE.Material | THREE.Material[];
    (Array.isArray(gridMat) ? gridMat : [gridMat]).forEach((m) => {
      m.transparent = true;
      m.opacity = 0.28;
    });
    scene.add(this.gridHelper);

    const ringGeom = new THREE.RingGeometry(3.18, 3.22, 96);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x64748b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.16,
    });
    this.glowRing = new THREE.Mesh(ringGeom, ringMat);
    this.glowRing.rotation.x = -Math.PI / 2;
    this.glowRing.position.y = 0.006;
    scene.add(this.glowRing);

    this.resizeObserver = new ResizeObserver(() => this.updateRendererSize());
    this.resizeObserver.observe(host);

    this.ngZone.runOutsideAngular(() => {
      const tick = () => {
        this.rafId = requestAnimationFrame(tick);
        this.controls?.update();
        this.renderer?.render(scene, camera);
      };
      tick();
    });
  }

  private buildShowroomRoom(scene: THREE.Scene): void {
    const group = new THREE.Group();
    group.name = 'ArchitecturalGlassShowroom';

    const roomW = 34; // X: -17..+17 (generous clearance beyond OrbitControls maxDistance)
    const roomD = 30; // Z: -15..+15
    const wallH = 10.6;

    this.wallMat = new THREE.MeshStandardMaterial({
      color: 0xdce2e8,
      roughness: 0.86,
      metalness: 0.04,
      envMapIntensity: 0.35,
    });

    this.ceilingMat = new THREE.MeshStandardMaterial({
      color: 0xd4dae2,
      roughness: 0.9,
      metalness: 0.03,
      envMapIntensity: 0.25,
    });

    this.baseboardMat = new THREE.MeshStandardMaterial({
      color: 0x333c48,
      roughness: 0.45,
      metalness: 0.45,
    });

    this.windowBackingMat = new THREE.MeshStandardMaterial({
      color: 0xe6ebf0,
      roughness: 0.95,
      metalness: 0.02,
      envMapIntensity: 0.2,
    });

    this.mullionMat = new THREE.MeshStandardMaterial({
      color: 0x2c333d,
      roughness: 0.36,
      metalness: 0.68,
    });

    this.glassWallMat = new THREE.MeshPhysicalMaterial({
      color: 0xd8e6f2,
      transparent: true,
      opacity: 0.22,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.4,
      depthWrite: false,
    });

    // Back, Front, Right, Left matte cool-grey architectural walls
    const backWall = new THREE.Mesh(new THREE.PlaneGeometry(roomW, wallH), this.wallMat);
    backWall.position.set(0, wallH / 2, -roomD / 2);
    backWall.receiveShadow = true;

    const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(roomW, wallH), this.wallMat);
    frontWall.position.set(0, wallH / 2, roomD / 2);
    frontWall.rotation.y = Math.PI;

    const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(roomD, wallH), this.wallMat);
    leftWall.position.set(-roomW / 2, wallH / 2, 0);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.receiveShadow = true;

    const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(roomD, wallH), this.wallMat);
    rightWall.position.set(roomW / 2, wallH / 2, 0);
    rightWall.rotation.y = -Math.PI / 2;

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(roomW, roomD), this.ceilingMat);
    ceiling.position.set(0, wallH, 0);
    ceiling.rotation.x = Math.PI / 2;

    group.add(backWall, frontWall, leftWall, rightWall, ceiling);

    // Thin dark charcoal aluminum skirting baseboards
    const baseH = 0.14;
    const baseBack = new THREE.Mesh(new THREE.BoxGeometry(roomW, baseH, 0.08), this.baseboardMat);
    baseBack.position.set(0, baseH / 2, -roomD / 2 + 0.04);
    const baseFront = new THREE.Mesh(new THREE.BoxGeometry(roomW, baseH, 0.08), this.baseboardMat);
    baseFront.position.set(0, baseH / 2, roomD / 2 - 0.04);
    const baseLeft = new THREE.Mesh(new THREE.BoxGeometry(0.08, baseH, roomD), this.baseboardMat);
    baseLeft.position.set(-roomW / 2 + 0.04, baseH / 2, 0);
    const baseRight = new THREE.Mesh(new THREE.BoxGeometry(0.08, baseH, roomD), this.baseboardMat);
    baseRight.position.set(roomW / 2 - 0.04, baseH / 2, 0);
    group.add(baseBack, baseFront, baseLeft, baseRight);

    // Glass curtain wall bay on Back wall
    const bayH = 6.2;
    const bayY = 0.14 + bayH / 2;
    const backBayW = 24.0;
    const backBacking = new THREE.Mesh(new THREE.PlaneGeometry(backBayW, bayH), this.windowBackingMat);
    backBacking.position.set(0, bayY, -roomD / 2 + 0.04);
    const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(backBayW, bayH), this.glassWallMat);
    backGlass.position.set(0, bayY, -roomD / 2 + 0.18);
    group.add(backBacking, backGlass);

    const mullionGeoBack = new THREE.BoxGeometry(0.09, bayH + 0.12, 0.14);
    const backPanels = 6;
    for (let i = 0; i <= backPanels; i++) {
      const m = new THREE.Mesh(mullionGeoBack, this.mullionMat);
      m.position.set(-backBayW / 2 + (backBayW / backPanels) * i, bayY, -roomD / 2 + 0.16);
      group.add(m);
    }
    const backTopRail = new THREE.Mesh(new THREE.BoxGeometry(backBayW + 0.18, 0.12, 0.18), this.mullionMat);
    backTopRail.position.set(0, 0.14 + bayH, -roomD / 2 + 0.16);
    const backMidRail = new THREE.Mesh(new THREE.BoxGeometry(backBayW + 0.18, 0.07, 0.14), this.mullionMat);
    backMidRail.position.set(0, 0.14 + bayH * 0.56, -roomD / 2 + 0.16);
    group.add(backTopRail, backMidRail);

    // Glass curtain wall bay on Left wall
    const leftBayW = 20.0;
    const leftBacking = new THREE.Mesh(new THREE.PlaneGeometry(leftBayW, bayH), this.windowBackingMat);
    leftBacking.position.set(-roomW / 2 + 0.04, bayY, 0);
    leftBacking.rotation.y = Math.PI / 2;
    const leftGlass = new THREE.Mesh(new THREE.PlaneGeometry(leftBayW, bayH), this.glassWallMat);
    leftGlass.position.set(-roomW / 2 + 0.18, bayY, 0);
    leftGlass.rotation.y = Math.PI / 2;
    group.add(leftBacking, leftGlass);

    const mullionGeoLeft = new THREE.BoxGeometry(0.14, bayH + 0.12, 0.09);
    const leftPanels = 5;
    for (let i = 0; i <= leftPanels; i++) {
      const m = new THREE.Mesh(mullionGeoLeft, this.mullionMat);
      m.position.set(-roomW / 2 + 0.16, bayY, -leftBayW / 2 + (leftBayW / leftPanels) * i);
      group.add(m);
    }
    const leftTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, leftBayW + 0.18), this.mullionMat);
    leftTopRail.position.set(-roomW / 2 + 0.16, 0.14 + bayH, 0);
    const leftMidRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, leftBayW + 0.18), this.mullionMat);
    leftMidRail.position.set(-roomW / 2 + 0.16, 0.14 + bayH * 0.56, 0);
    group.add(leftTopRail, leftMidRail);

    // Overhead emissive LED ceiling light strips (for realistic hood/roof/door reflections)
    this.ledStripMats = [];
    const housingGeo = new THREE.BoxGeometry(11.6, 0.12, 0.92);
    const panelGeo = new THREE.PlaneGeometry(11.2, 0.72);
    const stripZPositions = [-4.0, -1.35, 1.35, 4.0];
    for (const z of stripZPositions) {
      const housing = new THREE.Mesh(housingGeo, this.mullionMat);
      housing.position.set(0, 7.62, z);
      const ledMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xf8fafc,
        emissiveIntensity: 2.1,
        roughness: 0.2,
        metalness: 0.0,
      });
      this.ledStripMats.push(ledMat);
      const strip = new THREE.Mesh(panelGeo, ledMat);
      strip.position.set(0, 7.55, z);
      strip.rotation.x = Math.PI / 2;
      group.add(housing, strip);
    }

    this.showroomGroup = group;
    scene.add(group);
  }

  private computeHeroTarget(heightY: number): THREE.Vector3 {
    const hostWidth = this.canvasHost?.nativeElement?.clientWidth || 1280;
    if (hostWidth < 960) {
      return new THREE.Vector3(0, heightY, 0);
    }
    // Shift camera target slightly to screen-right so the car sits left of the floating configurator sidebar
    const forward = new THREE.Vector3(-DEFAULT_CAM_POS.x, 0, -DEFAULT_CAM_POS.z).normalize();
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();
    const shift = hostWidth >= 1280 ? 0.68 : 0.45;
    return new THREE.Vector3(right.x * shift, heightY, right.z * shift);
  }

  private clearCurrentCarModel(): void {
    if (this.contactShadowMesh) {
      this.contactShadowMesh.visible = false;
    }
    if (this.virtualCalipersGroup && this.scene) {
      this.scene.remove(this.virtualCalipersGroup);
      const geoms = new Set<THREE.BufferGeometry>();
      this.virtualCalipersGroup.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry) geoms.add(m.geometry);
      });
      for (const g of geoms) g.dispose();
      this.virtualCalipersGroup = undefined;
    }
    this.caliperMeshes = [];
    this.rimMeshes = [];
    if (this.carModel && this.scene) {
      this.scene.remove(this.carModel);
      this.carModel = undefined;
    }
    // Dispose only the 5 per-mount custom PBR materials (geometries/textures live safely in Model3dCacheService)
    this.bodyPaintMaterial?.dispose();
    this.rimPrimaryMaterial?.dispose();
    this.rimSecondaryMaterial?.dispose();
    this.caliperMaterial?.dispose();
    this.glassMaterial?.dispose();
    this.bodyPaintMaterial = undefined;
    this.rimPrimaryMaterial = undefined;
    this.rimSecondaryMaterial = undefined;
    this.caliperMaterial = undefined;
    this.glassMaterial = undefined;
    this.partStats.set(null);
  }

  private loadModelForSelectedCar(overrideUrl?: string, isFallback = false): void {
    if (this.destroyed || !this.scene) return;
    const reqId = ++this.loadRequestId;

    // Keep the currently displayed car visible while the new .glb loads in the background
    this.modelLoadError.set('');
    this.loadedFromCache.set(false);

    const car = this.selectedCar();
    const rawCarUrl = resolveCarModel3dUrl(car?.model3dUrl);
    const resolvedUrl = overrideUrl || rawCarUrl || FALLBACK_GLB_URL;
    const fallbackActive = isFallback || !rawCarUrl;
    this.activeModelLabel.set(car?.modelName || 'BMW Model');

    // 1. Instant clone from in-memory Map cache (zero refetch, zero flicker)
    const directCached = this.loadedSceneMap.get(resolvedUrl);
    const cachedClone = directCached ? directCached.clone(true) : this.modelCache.getClone(resolvedUrl);
    if (cachedClone) {
      this.modelLoading.set(false);
      this.modelUnavailable.set(false);
      this.usingFallbackModel.set(fallbackActive);
      this.loadProgress.set(100);
      this.loadedFromCache.set(true);
      try {
        this.mountGlbCar(cachedClone, resolvedUrl, true);
      } catch (err) {
        console.error('[3D Studio] Failed to mount cached GLB:', resolvedUrl, err);
        this.modelLoadError.set(`Unable to render 3D model (${resolvedUrl}).`);
      }
      return;
    }

    // 2. Background download (no blocking white loading card; current car stays visible)
    this.modelLoading.set(true);
    this.modelUnavailable.set(false);
    this.loadProgress.set(0);

    const loader = new GLTFLoader();
    loader.load(
      resolvedUrl,
      (gltf) => {
        if (this.destroyed || !this.scene) {
          disposeShowroomObject(gltf.scene);
          return;
        }
        // Store in both component Map and cross-route LRU cache
        if (!this.loadedSceneMap.has(resolvedUrl)) {
          this.loadedSceneMap.set(resolvedUrl, gltf.scene);
        }
        this.modelCache.store(resolvedUrl, gltf.scene, resolvedUrl);
        if (reqId !== this.loadRequestId) {
          return;
        }
        try {
          const clone = this.loadedSceneMap.get(resolvedUrl)!.clone(true);
          this.mountGlbCar(clone, resolvedUrl, false);
          this.ngZone.run(() => {
            this.usingFallbackModel.set(fallbackActive);
            this.modelUnavailable.set(false);
            this.loadProgress.set(100);
            this.modelLoading.set(false);
          });
        } catch (err) {
          console.error('[3D Studio] Failed to mount GLB:', resolvedUrl, err);
          if (resolvedUrl !== FALLBACK_GLB_URL) {
            this.ngZone.run(() => this.loadModelForSelectedCar(FALLBACK_GLB_URL, true));
            return;
          }
          this.ngZone.run(() => {
            this.modelLoading.set(false);
            this.modelUnavailable.set(!this.carModel);
            this.modelLoadError.set(`Unable to display 3D model from ${resolvedUrl}.`);
          });
        }
      },
      (event) => {
        if (this.destroyed || reqId !== this.loadRequestId) return;
        if (event.total > 0) {
          const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
          this.ngZone.run(() => this.loadProgress.set(pct));
        }
      },
      (err) => {
        console.error('[3D Studio] GLTFLoader error for', resolvedUrl, err);
        if (this.destroyed || reqId !== this.loadRequestId) return;
        if (resolvedUrl !== FALLBACK_GLB_URL) {
          this.ngZone.run(() => this.loadModelForSelectedCar(FALLBACK_GLB_URL, true));
          return;
        }
        this.ngZone.run(() => {
          this.modelLoading.set(false);
          this.modelUnavailable.set(!this.carModel);
          this.modelLoadError.set(
            `Unable to load 3D file from ${resolvedUrl}. Verify the file exists in Frontend/public/models/.`
          );
        });
      }
    );
  }

  private mountGlbCar(model: THREE.Group, sourceUrl: string, fromCache: boolean): void {
    if (!this.scene) return;
    this.clearCurrentCarModel();

    // Dedicated live-customizable PBR materials initialized cleanly per mount (never mutating cached templates)
    const initPaint = this.selectedPaint();
    this.bodyPaintMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initPaint.hex),
      metalness: initPaint.code === '300' ? 0.26 : 0.8,
      roughness: 0.17,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.55,
      side: THREE.DoubleSide,
    });

    const initWheel = this.selectedWheel();
    this.rimPrimaryMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initWheel.color),
      metalness: initWheel.metalness,
      roughness: initWheel.roughness,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.25,
      side: THREE.DoubleSide,
    });

    this.rimSecondaryMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initWheel.secondaryColor),
      metalness: Math.max(0.55, initWheel.metalness - 0.1),
      roughness: Math.min(0.42, initWheel.roughness + 0.08),
      clearcoat: 0.3,
      clearcoatRoughness: 0.25,
      envMapIntensity: 1.1,
      side: THREE.DoubleSide,
    });

    this.caliperMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(this.selectedCaliper().hex),
      emissive: new THREE.Color(this.selectedCaliper().hex),
      emissiveIntensity: this.getCaliperEmissive(this.selectedCaliper().hex),
      metalness: 0.62,
      roughness: 0.24,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.2,
      side: THREE.DoubleSide,
    });

    const tintStyle = this.getTintStyle(this.windowTint());
    this.glassMaterial = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(tintStyle.color),
      transparent: true,
      opacity: tintStyle.opacity,
      depthWrite: false,
      metalness: 0.2,
      roughness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.35,
      side: THREE.DoubleSide,
    });

    // Measure raw model bounds first for geometry-based wheel/caliper/body fallbacks
    model.position.set(0, 0, 0);
    model.scale.set(1, 1, 1);
    model.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(model);
    const rawSize = rawBox.getSize(new THREE.Vector3());
    const rawCenter = rawBox.getCenter(new THREE.Vector3());
    const rawHeight = Math.max(rawSize.y, 0.001);

    let bodyCount = 0;
    let rimCount = 0;
    let caliperCount = 0;
    let glassCount = 0;

    interface SlotRef {
      mesh: THREE.Mesh;
      slotIndex: number;
      isArray: boolean;
      mats: THREE.Material[];
      origMat: THREE.MeshStandardMaterial;
      matName: string;
      meshName: string;
      box: THREE.Box3;
      size: THREE.Vector3;
      center: THREE.Vector3;
      vCount: number;
    }

    const bodyFallbackCandidates: Array<SlotRef & { score: number }> = [];
    const unassignedSlots: SlotRef[] = [];
    const wheelBoxes: THREE.Box3[] = [];
    const wheelMeshes: THREE.Mesh[] = [];

    const assignSlot = (ref: { mesh: THREE.Mesh; slotIndex: number; isArray: boolean; mats: THREE.Material[] }, nextMat: THREE.Material) => {
      ref.mats[ref.slotIndex] = nextMat;
      ref.mesh.material = ref.isArray ? [...ref.mats] : nextMat;
    };

    let glassFallback = false;
    let rimFallback = false;
    let caliperFallback = false;
    let bodyFallback = false;

    // Wrap part detection safely so a quirky mesh never prevents mounting/rendering the car
    try {
    model.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mesh = obj;
      const isArray = Array.isArray(mesh.material);
      const mats = isArray ? [...(mesh.material as THREE.Material[])] : [mesh.material as THREE.Material];
      const meshName = (mesh.name || '').toLowerCase();
      let meshIsGlass = false;
      let changed = false;

      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      const meshBox = mesh.geometry.boundingBox
        ? mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld)
        : new THREE.Box3().setFromObject(mesh);
      const meshSize = meshBox.getSize(new THREE.Vector3());
      const meshCenter = meshBox.getCenter(new THREE.Vector3());
      const vCount = mesh.geometry?.getAttribute('position')?.count || 0;

      for (let i = 0; i < mats.length; i++) {
        const origMat = mats[i];
        if (!origMat) continue;
        const matName = (origMat.name || '').toLowerCase();
        const combined = `${matName} ${meshName}`;
        const stdMat = origMat as THREE.MeshStandardMaterial;
        const hasMap = !!stdMat.map;

        // 1. Brake Calipers (checked FIRST so "Car_Paint_-_Calipers" & "BreaksRedPaint" map to caliper, never body)
        if (this.isCaliperMaterial(matName, meshName)) {
          mats[i] = this.caliperMaterial!;
          if (!this.caliperMeshes.includes(mesh)) this.caliperMeshes.push(mesh);
          caliperCount++;
          changed = true;
          continue;
        }

        // 2. Window Glass (excludes red_glass / GlassRed taillights, lamps, mirrors, lenses)
        if (this.isWindowGlassMaterial(matName, meshName)) {
          mats[i] = this.glassMaterial!;
          meshIsGlass = true;
          glassCount++;
          changed = true;
          continue;
        }

        // 3. Alloy Wheels / Rim Finish (checks material name independently so "KIT00_FRONT_TIRE_A_mat_wheel2Parts" is NOT rejected!)
        if (this.isRimOrWheelMaterial(matName, meshName)) {
          wheelBoxes.push(meshBox.clone());
          wheelMeshes.push(mesh);
          if (hasMap && matName.includes('wheel1a')) {
            const uv = getUvBounds(mesh);
            if (uv) {
              const isTyreOrRotor = uv.spanU > 0.3 && uv.spanV > 0.3;
              const isRoundel = uv.centerU < 0.3 && uv.centerV < 0.3;
              const isSideBadge = uv.centerU < 0.42 && uv.centerV > 0.85;
              if (!isTyreOrRotor && !isRoundel && !isSideBadge) {
                if (uv.centerU > 0.8 && uv.centerV < 0.3) {
                  const isBright =
                    (uv.centerU >= 0.945 && uv.centerV < 0.185) ||
                    (uv.centerU < 0.945 && uv.centerV >= 0.185);
                  mats[i] = isBright ? this.rimPrimaryMaterial! : this.rimSecondaryMaterial!;
                  this.rimMeshes.push({ mesh, slotIndex: i, isArray, isSecondary: !isBright });
                  rimCount++;
                  changed = true;
                } else if (uv.centerU > 0.4 && uv.centerV > 0.7) {
                  mats[i] = this.rimSecondaryMaterial!;
                  this.rimMeshes.push({ mesh, slotIndex: i, isArray, isSecondary: true });
                  rimCount++;
                  changed = true;
                }
              }
            }
          } else if (!hasMap || this.isDedicatedRimMaterial(matName)) {
            // Fresh MeshPhysicalMaterial with map: null overrides baked diffuse textures & dark base colors
            const isDarkRim = /\b(dark|inner|barrel)\b/.test(tokenizeName(matName));
            mats[i] = isDarkRim ? this.rimSecondaryMaterial! : this.rimPrimaryMaterial!;
            this.rimMeshes.push({ mesh, slotIndex: i, isArray, isSecondary: isDarkRim });
            rimCount++;
            changed = true;
          }
          continue;
        }

        const slotRef: SlotRef = {
          mesh,
          slotIndex: i,
          isArray,
          mats,
          origMat: stdMat,
          matName,
          meshName,
          box: meshBox,
          size: meshSize,
          center: meshCenter,
          vCount,
        };

        // Track tyres for wheelBoxes so caliper fallback can locate them even if rims didn't match by name
        if (includesAny(combined, ['tire', 'tyre', 'tiresgum', 'toyo'])) {
          wheelBoxes.push(meshBox.clone());
          wheelMeshes.push(mesh);
          continue;
        }

        // 4. Rule 1: Word-boundary Body Paint Match (stops "doors", "black_paint", "trunkwind", "bottom chassis" false matches)
        if (this.isBodyPaintMaterial(matName, meshName)) {
          mats[i] = this.bodyPaintMaterial!;
          bodyCount++;
          changed = true;
          continue;
        }

        unassignedSlots.push(slotRef);

        if (
          !stdMat.transparent &&
          (stdMat.opacity === undefined || stdMat.opacity >= 0.9) &&
          !BODY_EXCLUSION_RE.test(tokenizeName(matName)) &&
          vCount >= 150 &&
          !BODY_EXCLUSION_RE.test(tokenizeName(combined))
        ) {
          const volume = Math.max(0, meshSize.x * meshSize.y * meshSize.z);
          bodyFallbackCandidates.push({ ...slotRef, score: vCount * (1 + volume) });
        }
      }

      if (changed) {
        mesh.material = isArray ? mats : mats[0];
      }

      mesh.castShadow = !meshIsGlass;
      mesh.receiveShadow = true;
    });

    // Fallback A — Window Glass: detect any transparent / transmissive non-light mesh if 0 glass matched by name
    if (glassCount === 0) {
      for (const slot of unassignedSlots) {
        const m = slot.origMat as THREE.MeshPhysicalMaterial;
        const isTrans =
          m.transparent === true ||
          (typeof m.opacity === 'number' && m.opacity < 0.95) ||
          (typeof m.transmission === 'number' && m.transmission > 0);
        const t = `${slot.matName} ${slot.meshName}`;
        const blocked = includesAny(t, ['light', 'lamp', 'headlight', 'taillight', 'led', 'red', 'amber', 'badge', 'logo', 'decal', 'shadow', 'mirror', 'floor', 'plane']);
        if (isTrans && !blocked) {
          assignSlot(slot, this.glassMaterial!);
          slot.mesh.castShadow = false;
          glassCount++;
          glassFallback = true;
        }
      }
    }

    // Fallback B — Alloy Wheels / Rims: lower-corner radial meshes when fewer than 2 rim meshes matched by name
    if (rimCount < 2) {
      const baseCornerFilter = (slot: SlotRef): boolean => {
        if (slot.vCount < 60) return false;
        const matT = tokenizeName(slot.matName);
        const meshT = tokenizeName(slot.meshName);
        if (
          /\b(tire|tyre|tires|tyres|rubber|tread|sidewall|toyo|tiresgum|glass|window|wndow|light|lamp|interior|seat|dash|steering|caliper|calliper|brake|disc|rotor|badge|logo|emblem|plate|exhaust)\b/.test(matT) ||
          /\b(tire|tyre|rubber|sidewall|glass|window|light|lamp|interior|seat|dash|steering|body|paint)\b/.test(meshT)
        ) {
          return false;
        }
        const nearFloor = slot.box.min.y <= rawBox.min.y + rawHeight * 0.36;
        const belowBelt = slot.box.max.y <= rawBox.min.y + rawHeight * 0.6;
        const awayX = Math.abs(slot.center.x - rawCenter.x) > rawSize.x * 0.14;
        const awayZ = Math.abs(slot.center.z - rawCenter.z) > rawSize.z * 0.14;
        const maxDim = Math.max(slot.size.x, slot.size.y, slot.size.z);
        const compactWheel = maxDim > rawHeight * 0.06 && maxDim <= rawHeight * 0.72;
        return nearFloor && belowBelt && awayX && awayZ && compactWheel;
      };

      // Pass 1: Metallic or bright neutral lower-corner meshes (protects black rubber tyres)
      let cornerCandidates = unassignedSlots.filter((slot) => {
        if (!baseCornerFilter(slot)) return false;
        const col = slot.origMat.color;
        const lum = col ? 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b : 0;
        const isMetallic = (slot.origMat.metalness ?? 0) >= 0.4;
        const isBrightNeutral = lum >= 0.25;
        return isMetallic || isBrightNeutral;
      });

      // Pass 2 (for generic models like i5 M60 where every material has metalness=0): compact lower-corner meshes
      if (cornerCandidates.length < 2) {
        cornerCandidates = unassignedSlots.filter((slot) => {
          if (!baseCornerFilter(slot)) return false;
          const col = slot.origMat.color;
          const lum = col ? 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b : 0.2;
          return lum >= 0.08 && slot.vCount >= 100 && slot.vCount <= 45000;
        });
      }

      for (const slot of cornerCandidates.slice(0, 120)) {
        assignSlot(slot, this.rimPrimaryMaterial!);
        this.rimMeshes.push({ mesh: slot.mesh, slotIndex: slot.slotIndex, isArray: slot.isArray, isSecondary: false });
        wheelBoxes.push(slot.box.clone());
        wheelMeshes.push(slot.mesh);
        rimCount++;
        rimFallback = true;
      }
    }

    // Fallback C — Brake Calipers: small colored/accent meshes inside the 4 wheel bounding boxes
    if (caliperCount === 0 && wheelBoxes.length > 0) {
      const expandedZones = wheelBoxes.map((b) => {
        const s = b.getSize(new THREE.Vector3());
        return { zone: b.clone().expandByScalar(Math.max(s.x, s.y, s.z) * 0.12), diam: Math.max(s.x, s.y, s.z) };
      });
      for (const slot of unassignedSlots) {
        if (slot.mesh.material === this.rimPrimaryMaterial || slot.mesh.material === this.glassMaterial) continue;
        const t = `${slot.matName} ${slot.meshName}`;
        if (includesAny(t, ['tire', 'tyre', 'rubber', 'disc', 'rotor', 'badge', 'logo', 'light', 'glass'])) continue;
        const maxDim = Math.max(slot.size.x, slot.size.y, slot.size.z);
        const inZone = expandedZones.find(
          (z) => z.zone.containsPoint(slot.center) && maxDim < z.diam * 0.55 && maxDim > z.diam * 0.08
        );
        if (!inZone) continue;
        const col = slot.origMat.color;
        if (!col) continue;
        const lum = 0.2126 * col.r + 0.7152 * col.g + 0.0722 * col.b;
        if (lum < 0.1) continue; // skip pitch-black wheel well liners
        assignSlot(slot, this.caliperMaterial!);
        if (!this.caliperMeshes.includes(slot.mesh)) this.caliperMeshes.push(slot.mesh);
        caliperCount++;
        caliperFallback = true;
      }
    }

    // Fallback D — Body Paint: largest non-excluded opaque mesh(es) when generic Sketchfab names matched 0 body parts
    if (bodyCount === 0 && bodyFallbackCandidates.length > 0) {
      bodyFallbackCandidates.sort((a, b) => b.score - a.score);
      const topScore = bodyFallbackCandidates[0].score;
      const picked = bodyFallbackCandidates.filter(
        (c, idx) =>
          (c.mesh.material !== this.rimPrimaryMaterial &&
            c.mesh.material !== this.glassMaterial &&
            c.mesh.material !== this.caliperMaterial) &&
          (idx === 0 || (idx < 3 && c.score >= topScore * 0.45))
      );
      for (const c of picked) {
        assignSlot(c, this.bodyPaintMaterial!);
        bodyCount++;
      }
      bodyFallback = picked.length > 0;
    }

    // Always re-apply active Paint, Wheels, Calipers, Window Tint & Lighting immediately after mount
    this.applyAllCustomizations();
    } catch (detectErr) {
      console.error('[3D Studio] Part detection error (rendering original materials):', detectErr);
    }

    // Auto-scale & auto-center so longest dimension fits ~4.8 units and bottom rests on floor y = 0
    const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z, 0.001);
    const scaleFactor = 4.8 / maxDim;
    model.scale.setScalar(scaleFactor);
    model.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(model);
    const center = scaledBox.getCenter(new THREE.Vector3());
    model.position.x -= center.x;
    model.position.z -= center.z;
    model.position.y -= scaledBox.min.y;
    model.visible = true;
    model.updateMatrixWorld(true);

    // Match contact shadow footprint tightly to scaled vehicle dimensions
    if (this.contactShadowMesh) {
      const s = scaledBox.getSize(new THREE.Vector3());
      const spanX = Math.max(2.6, s.x * 1.24);
      const spanZ = Math.max(2.6, s.z * 1.22);
      this.contactShadowMesh.scale.set(spanX / 5.8, spanZ / 3.2, 1);
      this.contactShadowMesh.visible = true;
    }

    const height = Math.max(0.5, scaledBox.max.y - scaledBox.min.y);
    if (this.controls && this.camera) {
      this.controls.target.copy(this.computeHeroTarget(Math.max(0.55, height * 0.42)));
      if (!this.hasInitialFrame) {
        this.camera.position.copy(DEFAULT_CAM_POS);
        this.hasInitialFrame = true;
      }
      this.controls.update();
    }

    // Auto-generate 4 sleek curved virtual 3D brake calipers if this .glb has no separate caliper meshes
    let virtualCalipers = false;
    if (this.caliperMeshes.length === 0) {
      try {
        const generated = this.attachVirtualCalipers(wheelMeshes, scaledBox);
        caliperCount = generated;
        virtualCalipers = generated > 0;
      } catch (calErr) {
        console.error('[3D Studio] Virtual caliper placement error:', calErr);
      }
    }

    this.carModel = model;
    this.scene.add(model);
    if (this.renderer && this.camera) {
      this.updateRendererSize();
      this.renderer.render(this.scene, this.camera);
    }
    this.partStats.set({
      bodyCount,
      rimCount,
      caliperCount,
      glassCount,
      bodyFallback,
      rimFallback,
      caliperFallback,
      glassFallback,
    });

    console.table([
      {
        carName: this.selectedCar()?.modelName || 'Unknown',
        cached: fromCache,
        bodyCount,
        rimCount,
        caliperCount,
        glassCount,
        virtualCalipers,
        bodyFallback,
        rimFallback,
        caliperFallback,
        glassFallback,
      },
    ]);
  }

  private attachVirtualCalipers(wheelMeshes: THREE.Mesh[], scaledBox: THREE.Box3): number {
    if (!this.scene || !this.caliperMaterial) return 0;

    const scaledSize = scaledBox.getSize(new THREE.Vector3());
    // Shorter horizontal axis is track width (lateral); longer is wheelbase (longitudinal)
    const lateralIsX = scaledSize.x <= scaledSize.z;
    const width = lateralIsX ? scaledSize.x : scaledSize.z;
    const length = lateralIsX ? scaledSize.z : scaledSize.x;

    // Cluster detected wheel meshes (post-scaling) into the 4 corners around origin
    const quadrants = new Map<string, THREE.Box3>();
    for (const wm of wheelMeshes) {
      if (!wm.geometry.boundingBox) wm.geometry.computeBoundingBox();
      const b = wm.geometry.boundingBox
        ? wm.geometry.boundingBox.clone().applyMatrix4(wm.matrixWorld)
        : new THREE.Box3().setFromObject(wm);
      const s = b.getSize(new THREE.Vector3());
      const c = b.getCenter(new THREE.Vector3());
      const maxDim = Math.max(s.x, s.y, s.z);
      // Skip combined multi-wheel meshes spanning across the whole car width/length
      if (maxDim > scaledSize.y * 0.85) continue;
      const latVal = lateralIsX ? c.x : c.z;
      const longVal = lateralIsX ? c.z : c.x;
      if (Math.abs(latVal) < width * 0.14 || Math.abs(longVal) < length * 0.12) continue;
      const key = `${latVal >= 0 ? '+' : '-'}:${longVal >= 0 ? '+' : '-'}`;
      const existing = quadrants.get(key);
      if (existing) {
        existing.union(b);
      } else {
        quadrants.set(key, b);
      }
    }

    interface WheelPlacement {
      cx: number;
      cy: number;
      cz: number;
      radius: number;
      latSign: number;
      longSign: number;
      outerLat: number;
      wheelWidth: number;
    }

    const placements: WheelPlacement[] = [];
    if (quadrants.size === 4) {
      for (const b of quadrants.values()) {
        const c = b.getCenter(new THREE.Vector3());
        const s = b.getSize(new THREE.Vector3());
        const latCenter = lateralIsX ? c.x : c.z;
        const longCenter = lateralIsX ? c.z : c.x;
        const latSign = latCenter >= 0 ? 1 : -1;
        const longSign = longCenter >= 0 ? 1 : -1;
        const wheelWidth = Math.max(0.16, Math.min(0.42, lateralIsX ? s.x : s.z));
        const radius = Math.max(0.24, Math.min(0.44, s.y * 0.5));
        const outerLat = latSign > 0 ? (lateralIsX ? b.max.x : b.max.z) : (lateralIsX ? b.min.x : b.min.z);
        placements.push({ cx: c.x, cy: c.y, cz: c.z, radius, latSign, longSign, outerLat, wheelWidth });
      }
    } else {
      // Fallback axle coordinates derived cleanly from the scaled car bounds
      const radius = Math.max(0.28, Math.min(0.38, scaledSize.y * 0.24));
      const latOffset = width * 0.42;
      const longOffset = length * 0.305;
      const wheelWidth = 0.24;
      for (const latSign of [-1, 1]) {
        for (const longSign of [-1, 1]) {
          placements.push({
            cx: lateralIsX ? latSign * latOffset : longSign * longOffset,
            cy: scaledBox.min.y + radius,
            cz: lateralIsX ? longSign * longOffset : latSign * latOffset,
            radius,
            latSign,
            longSign,
            outerLat: latSign * (latOffset + wheelWidth * 0.5),
            wheelWidth,
          });
        }
      }
    }

    // Build a sleek beveled curved M-Performance brake caliper profile
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 0.21, -0.52, 0.52, false);
    shape.absarc(0, 0, 0.145, 0.52, -0.52, true);
    shape.closePath();

    const caliperGeom = new THREE.ExtrudeGeometry(shape, {
      depth: 0.056,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    caliperGeom.center();

    const group = new THREE.Group();
    group.name = 'VirtualBrakeCalipers';

    for (const p of placements) {
      const mesh = new THREE.Mesh(caliperGeom, this.caliperMaterial);
      const scaleRatio = Math.max(0.85, Math.min(1.2, p.radius / 0.34));
      mesh.scale.setScalar(scaleRatio);

      // Tuck inward from the outer rim face so calipers sit cleanly behind the alloy spokes
      const inset = Math.max(0.075, p.wheelWidth * 0.34);
      const latPos = p.outerLat - p.latSign * inset;
      const longShift = p.longSign * (p.radius * 0.36);

      if (lateralIsX) {
        mesh.position.set(latPos, p.cy + p.radius * 0.08, p.cz - longShift * 0.5);
        mesh.rotation.y = p.latSign > 0 ? Math.PI / 2 : -Math.PI / 2;
      } else {
        mesh.position.set(p.cx - longShift * 0.5, p.cy + p.radius * 0.08, latPos);
        mesh.rotation.y = p.latSign > 0 ? 0 : Math.PI;
      }

      mesh.castShadow = false;
      mesh.receiveShadow = true;
      group.add(mesh);
      this.caliperMeshes.push(mesh);
    }

    this.virtualCalipersGroup = group;
    this.scene.add(group);
    return this.caliperMeshes.length;
  }

  private isBodyPaintMaterial(matName: string, meshName: string): boolean {
    const mat = tokenizeName(matName);
    const mesh = tokenizeName(meshName);
    if (BODY_EXCLUSION_RE.test(mat)) return false;
    if (/black_paint|black paint|kuzov_black|kuzov black|back_black|matte_black|gloss_black|carbon/.test(matName)) {
      return false;
    }
    const hasExplicitPaint = /carpaint|car_paint|bodypaint|paint|metallic|whitecar|kuzov_1/.test(matName);
    if (BODY_EXCLUSION_RE.test(mesh) && !hasExplicitPaint) return false;
    const isGenericMat = !mat || /^material \d*$/.test(mat) || mat === 'default' || mat.startsWith('model');
    return BODY_MATCH_RE.test(mat) || (isGenericMat && BODY_MATCH_RE.test(mesh));
  }

  private isDedicatedRimMaterial(matName: string): boolean {
    const mat = tokenizeName(matName);
    return (
      /\b(rim|rims|alloy|alloys|mag|felge|jante|spoke|spokes|centercap|ring|star|blade)\b/.test(mat) ||
      /blackrims|rim_black|rim_chrome|wheel2partsshiny|wheel2dark|wheel0011|wheel1mtl|^metal_r$|^chome_r$/.test(matName)
    );
  }

  private isCaliperMaterial(matName: string, meshName: string): boolean {
    const mat = tokenizeName(matName);
    const mesh = tokenizeName(meshName);
    const t = `${mat} ${mesh}`;
    if (/\b(badge|badges|logo|decal|disc|discs|rotor|rotors|pedal|light|lights|lamp|glass|thirdbrake|tormoz)\b/.test(t)) {
      return false;
    }
    if (/\b(caliper|calipers|calliper|callipers|brembo|klotz|etrier|pad|pads)\b/.test(t)) {
      return true;
    }
    if (/breaksredpaint|koleso_support|koleso support/.test(matName)) {
      return true;
    }
    return /\b(brake|break|brakes|breaks)\b/.test(mat) && /\b(paint|red|blue|gold|yellow|caliper|calliper|support)\b/.test(mat);
  }

  private isWindowGlassMaterial(matName: string, meshName: string): boolean {
    const mat = tokenizeName(matName);
    const mesh = tokenizeName(meshName);
    const t = `${mat} ${mesh}`;
    if (
      /\b(red|tail|brake|amber|orange|lamp|lamps|headlight|headlights|light|lights|lightglass|mirror|mirrors|led|optglass|opttrans|lens|blink|signal|border|frame)\b/.test(t) ||
      /glassred|red_glass|lights_glass|light_glass|lightglass/.test(matName)
    ) {
      return false;
    }
    return (
      /\b(window|windows|wndow|windshield|windscreen|glazing|vitre|scheibe|sideglass|rear glass|sunroof|panarama|panorama|trunkwind|wind|glass)\b/.test(mat) ||
      /^glass(\b|\d|_|-)/.test(matName)
    );
  }

  private isRimOrWheelMaterial(matName: string, meshName: string): boolean {
    const mat = tokenizeName(matName);
    const mesh = tokenizeName(meshName);
    // Strict exclusions checked on MATERIAL name so meshes like "KIT00_FRONT_TIRE_A_mat_wheel2Parts" STILL match!
    if (
      /\b(steering|trim|trims|blacktrims|tire|tyre|tires|tyres|rubber|tread|sidewall|toyo|tiresgum|badge|badges|logo|glass|window|wndow|body|paint|disc|discs|rotor|rotors|caliper|calliper|brake|tormoz|support)\b/.test(mat) ||
      /trim|tire|tyre|tormoz|disc|rotor|steering|sidewall|rubber/.test(matName)
    ) {
      return false;
    }
    if (/\bsteering\b/.test(mesh)) return false;
    if (/\bhub\b/.test(mat) && !/\b(rim|rims|alloy|wheel)\b/.test(mat)) return false;
    // Matches dedicated artist rim materials (MEtal_R, Chome_R on X3/X7) + all standard rim tokens
    if (matName === 'metal_r' || matName === 'chome_r') return true;
    return (
      /\b(rim|rims|alloy|alloys|wheel|wheels|spoke|spokes|mag|felge|jante|centercap|ring|star|blade)\b/.test(mat) ||
      /blackrims|rim_black|rim_chrome|wheel2partsshiny|wheel2dark|wheel1a|wheel0011|wheel1mtl/.test(matName)
    );
  }

  private getCaliperEmissive(hex: string): number {
    return hex.toLowerCase() === '#111827' || hex.toLowerCase() === '#0f172a' || hex.toLowerCase() === '#000000'
      ? 0.04
      : 0.14;
  }

  private getTintStyle(preset: TintPreset): { color: string; opacity: number } {
    if (preset === 'light') return { color: '#9db4c0', opacity: 0.35 };
    if (preset === 'dark') return { color: '#070b14', opacity: 0.88 };
    return { color: '#1e293b', opacity: 0.62 };
  }

  private applyAllCustomizations(): void {
    this.applyPaintMaterial(this.selectedPaint());
    this.applyWheelMaterial(this.selectedWheel());
    this.applyCaliperMaterial(this.selectedCaliper());
    this.applyTintMaterial(this.windowTint());
    this.applyLighting(this.lightingPreset());
  }

  private applyPaintMaterial(paint: BmwPaintOption): void {
    if (!this.bodyPaintMaterial) return;
    this.bodyPaintMaterial.color.set(paint.hex);
    this.bodyPaintMaterial.metalness = paint.code === '300' ? 0.26 : 0.8;
    this.bodyPaintMaterial.roughness = 0.17;
    this.bodyPaintMaterial.clearcoat = 1.0;
    this.bodyPaintMaterial.clearcoatRoughness = 0.06;
    this.bodyPaintMaterial.envMapIntensity = 1.55;
    this.bodyPaintMaterial.needsUpdate = true;
  }

  private applyWheelMaterial(wheel: BmwWheelOption): void {
    if (this.rimPrimaryMaterial) {
      this.rimPrimaryMaterial.map = null;
      this.rimPrimaryMaterial.color.set(wheel.color);
      this.rimPrimaryMaterial.metalness = wheel.metalness;
      this.rimPrimaryMaterial.roughness = wheel.roughness;
      this.rimPrimaryMaterial.needsUpdate = true;
    }
    if (this.rimSecondaryMaterial) {
      this.rimSecondaryMaterial.map = null;
      this.rimSecondaryMaterial.color.set(wheel.secondaryColor);
      this.rimSecondaryMaterial.metalness = Math.max(0.55, wheel.metalness - 0.1);
      this.rimSecondaryMaterial.roughness = Math.min(0.42, wheel.roughness + 0.08);
      this.rimSecondaryMaterial.needsUpdate = true;
    }
    // Guarantee every tracked rim mesh slot points at the live material and redraws immediately
    for (const ref of this.rimMeshes) {
      const targetMat = ref.isSecondary ? this.rimSecondaryMaterial : this.rimPrimaryMaterial;
      if (!targetMat) continue;
      if (ref.isArray) {
        const arr = [...(ref.mesh.material as THREE.Material[])];
        arr[ref.slotIndex] = targetMat;
        ref.mesh.material = arr;
      } else {
        ref.mesh.material = targetMat;
      }
    }
  }

  private applyCaliperMaterial(caliper: BmwCaliperOption): void {
    const emissiveInt = this.getCaliperEmissive(caliper.hex);
    if (this.caliperMaterial) {
      this.caliperMaterial.color.set(caliper.hex);
      this.caliperMaterial.emissive.set(caliper.hex);
      this.caliperMaterial.emissiveIntensity = emissiveInt;
      this.caliperMaterial.needsUpdate = true;
    }
    for (const mesh of this.caliperMeshes) {
      const m = mesh.material as THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
      if (m && !Array.isArray(m) && m !== this.caliperMaterial && 'color' in m) {
        m.color.set(caliper.hex);
        if ('emissive' in m) {
          m.emissive.set(caliper.hex);
          m.emissiveIntensity = emissiveInt;
        }
        m.needsUpdate = true;
      }
    }
  }

  private applyTintMaterial(preset: TintPreset): void {
    if (!this.glassMaterial) return;
    const style = this.getTintStyle(preset);
    this.glassMaterial.color.set(style.color);
    this.glassMaterial.opacity = style.opacity;
    this.glassMaterial.needsUpdate = true;
  }

  protected onCategoryChange(cat: string): void {
    this.categoryFilter.set(cat);
    const list = this.filteredCars();
    if (list.length && !list.some((c) => c._id === this.selectedCarId())) {
      this.selectedCarId.set(list[0]._id);
      this.loadModelForSelectedCar();
    }
  }

  protected onCarChange(id: string): void {
    if (id === this.selectedCarId()) return;
    this.sound.stop();
    this.selectedCarId.set(id);
    this.loadModelForSelectedCar();
  }

  protected toggleEngineSound(): void {
    const car = this.selectedCar();
    this.sound.toggle(`studio-${car?._id || 'default'}`, car);
  }

  protected selectPaint(paint: BmwPaintOption): void {
    this.selectedPaint.set(paint);
    this.applyPaintMaterial(paint);
  }

  protected selectWheel(wheel: BmwWheelOption): void {
    this.selectedWheel.set(wheel);
    this.applyWheelMaterial(wheel);
  }

  protected selectCaliper(caliper: BmwCaliperOption): void {
    this.selectedCaliper.set(caliper);
    this.applyCaliperMaterial(caliper);
  }

  protected selectTint(preset: TintPreset): void {
    this.windowTint.set(preset);
    this.applyTintMaterial(preset);
  }

  protected selectLighting(preset: LightingPreset): void {
    this.lightingPreset.set(preset);
    this.applyLighting(preset);
  }

  protected selectInterior(trim: InteriorTrimOption): void {
    this.selectedInterior.set(trim);
  }

  protected applyAiStyle(presetOrQuery?: StylePresetMatch | string): void {
    const match =
      typeof presetOrQuery === 'object' && presetOrQuery
        ? presetOrQuery
        : this.aiAssistant.matchStylePreset(
            typeof presetOrQuery === 'string' ? presetOrQuery : this.aiStyleQuery
          );
    const paint = this.paints.find((p) => p.code === match.paintCode) || this.paints[0];
    const wheel = this.wheels.find((w) => w.id === match.wheelId) || this.wheels[0];
    const caliper = this.calipers.find((c) => c.name === match.caliperName) || this.calipers[0];
    this.selectPaint(paint);
    this.selectWheel(wheel);
    this.selectCaliper(caliper);
    this.selectLighting(match.lightingPreset);
    this.appliedAiStyle.set(match);
    if (typeof presetOrQuery === 'object') {
      this.aiStyleQuery = presetOrQuery.label;
    } else if (typeof presetOrQuery === 'string') {
      this.aiStyleQuery = presetOrQuery;
    }
  }

  protected toggleFloorGrid(): void {
    const next = !this.showFloorGrid();
    this.showFloorGrid.set(next);
    if (this.gridHelper) {
      this.gridHelper.visible = next;
    }
  }

  protected toggleHeadlights(): void {
    this.setHeadlights(!this.headlightsOn());
  }

  protected setHeadlights(on: boolean): void {
    this.headlightsOn.set(on);
    const intensity = on ? (this.lightingPreset() === 'daylight' ? 28 : 48) : 0;
    if (this.headlightLeft) this.headlightLeft.intensity = intensity;
    if (this.headlightRight) this.headlightRight.intensity = intensity;
  }

  protected setCameraAngle(view: 'front' | 'rear' | 'side' | 'interior' | 'exterior'): void {
    if (view === 'interior' || view === 'exterior') {
      this.setCameraView(view);
      return;
    }
    this.activeCameraView.set('exterior');
    this.autoRotate.set(false);
    if (this.controls) this.controls.autoRotate = false;
    if (!this.camera || !this.controls) return;
    const heightTarget = this.carModel
      ? Math.max(0.55, new THREE.Box3().setFromObject(this.carModel).getSize(new THREE.Vector3()).y * 0.42)
      : DEFAULT_TARGET.y;
    if (view === 'front') {
      this.camera.position.set(0.0, 1.32, 6.9);
      this.controls.target.set(0, heightTarget, 0);
    } else if (view === 'rear') {
      this.camera.position.set(0.0, 1.42, -6.9);
      this.controls.target.set(0, heightTarget, 0);
    } else if (view === 'side') {
      this.camera.position.set(7.2, 1.28, 0.2);
      this.controls.target.copy(this.computeHeroTarget(heightTarget));
    }
    this.controls.update();
  }

  protected setCameraView(view: CameraViewPreset): void {
    this.activeCameraView.set(view);
    if (!this.camera || !this.controls) return;
    if (view === 'interior') {
      this.autoRotate.set(false);
      this.controls.autoRotate = false;
      const box = this.carModel ? new THREE.Box3().setFromObject(this.carModel) : null;
      const h = box ? box.getSize(new THREE.Vector3()).y : 1.4;
      this.camera.position.set(0.32, Math.max(0.88, h * 0.68), 0.15);
      this.controls.target.set(0, Math.max(0.72, h * 0.56), 1.45);
      this.controls.update();
    } else {
      this.resetCamera();
    }
  }

  private applyLighting(preset: LightingPreset): void {
    if (
      !this.scene ||
      !this.ambientLight ||
      !this.hemiLight ||
      !this.keyLight ||
      !this.rimLeft ||
      !this.rimRight ||
      !this.floorMat ||
      !this.glowRing
    ) {
      return;
    }
    const ringMat = this.glowRing.material as THREE.MeshBasicMaterial;
    const shadowMat = this.contactShadowMesh?.material as THREE.MeshBasicMaterial | undefined;
    if (preset === 'daylight') {
      // Minimal Architectural Glass Showroom (Photorealistic Default)
      if (this.renderer) this.renderer.toneMappingExposure = 0.95;
      this.scene.background = new THREE.Color(0xdfe4ea);
      this.scene.fog = new THREE.Fog(0xdfe4ea, 12, 32);
      this.scene.environmentIntensity = 1.3;
      this.floorMat.color.set(0xcfd5dc);
      this.floorMat.metalness = 0.14;
      this.floorMat.roughness = 0.3;
      this.floorMat.envMapIntensity = 0.85;
      this.ambientLight.intensity = 0.38;
      this.hemiLight.color.set(0xffffff);
      this.hemiLight.groundColor.set(0xcfd8e3);
      this.hemiLight.intensity = 0.85;
      this.keyLight.color.set(0xfdfefe);
      this.keyLight.intensity = 2.8;
      this.rimLeft.color.set(0xdceeff);
      this.rimLeft.intensity = 1.85;
      this.rimRight.color.set(0xeef3f8);
      this.rimRight.intensity = 0.65;
      ringMat.color.set(0x64748b);
      ringMat.opacity = 0.16;
      if (this.headlightsOn()) {
        if (this.headlightLeft) this.headlightLeft.intensity = 28;
        if (this.headlightRight) this.headlightRight.intensity = 28;
      }
      if (shadowMat) shadowMat.opacity = 0.72;
      if (this.wallMat) this.wallMat.color.set(0xdce2e8);
      if (this.ceilingMat) this.ceilingMat.color.set(0xd4dae2);
      if (this.windowBackingMat) this.windowBackingMat.color.set(0xe6ebf0);
      if (this.baseboardMat) this.baseboardMat.color.set(0x333c48);
      if (this.mullionMat) this.mullionMat.color.set(0x2c333d);
      if (this.glassWallMat) {
        this.glassWallMat.color.set(0xd8e6f2);
        this.glassWallMat.opacity = 0.22;
      }
      this.ledStripMats.forEach((m) => {
        m.color.set(0xffffff);
        m.emissive.set(0xf8fafc);
        m.emissiveIntensity = 2.1;
      });
    } else if (preset === 'msport') {
      if (this.renderer) this.renderer.toneMappingExposure = 1.04;
      this.scene.background = new THREE.Color(0x060918);
      this.scene.fog = new THREE.Fog(0x060918, 12, 32);
      this.scene.environmentIntensity = 0.78;
      this.floorMat.color.set(0x090b1a);
      this.floorMat.metalness = 0.72;
      this.floorMat.roughness = 0.18;
      this.floorMat.envMapIntensity = 0.85;
      this.ambientLight.intensity = 0.22;
      this.hemiLight.color.set(0x0066b1);
      this.hemiLight.groundColor.set(0x0b1220);
      this.hemiLight.intensity = 0.45;
      this.keyLight.color.set(0xf8fafc);
      this.keyLight.intensity = 2.4;
      this.rimLeft.color.set(0x0066b1);
      this.rimLeft.intensity = 4.2;
      this.rimRight.color.set(0xe31837);
      this.rimRight.intensity = 4.2;
      ringMat.color.set(0xe31837);
      ringMat.opacity = 0.78;
      if (this.headlightsOn()) {
        if (this.headlightLeft) this.headlightLeft.intensity = 48;
        if (this.headlightRight) this.headlightRight.intensity = 48;
      }
      if (shadowMat) shadowMat.opacity = 0.45;
      if (this.wallMat) this.wallMat.color.set(0x0b0e1e);
      if (this.ceilingMat) this.ceilingMat.color.set(0x070814);
      if (this.windowBackingMat) this.windowBackingMat.color.set(0x0f152c);
      if (this.baseboardMat) this.baseboardMat.color.set(0x111827);
      if (this.mullionMat) this.mullionMat.color.set(0x111827);
      if (this.glassWallMat) {
        this.glassWallMat.color.set(0x1e293b);
        this.glassWallMat.opacity = 0.36;
      }
      this.ledStripMats.forEach((m, idx) => {
        const isRed = idx >= Math.floor(this.ledStripMats.length / 2);
        const col = isRed ? 0xe31837 : 0x0066b1;
        m.color.set(col);
        m.emissive.set(col);
        m.emissiveIntensity = 2.4;
      });
    } else {
      // Midnight Cyber
      if (this.renderer) this.renderer.toneMappingExposure = 1.04;
      this.scene.background = new THREE.Color(0x060b14);
      this.scene.fog = new THREE.Fog(0x060b14, 12, 32);
      this.scene.environmentIntensity = 0.78;
      this.floorMat.color.set(0x09101d);
      this.floorMat.metalness = 0.78;
      this.floorMat.roughness = 0.24;
      this.floorMat.envMapIntensity = 0.85;
      this.ambientLight.intensity = 0.24;
      this.hemiLight.color.set(0xbbe1fa);
      this.hemiLight.groundColor.set(0x0b1220);
      this.hemiLight.intensity = 0.48;
      this.keyLight.color.set(0xffffff);
      this.keyLight.intensity = 2.25;
      this.rimLeft.color.set(0x00d4ff);
      this.rimLeft.intensity = 2.6;
      this.rimRight.color.set(0x2563eb);
      this.rimRight.intensity = 1.6;
      ringMat.color.set(0x00d4ff);
      ringMat.opacity = 0.74;
      if (this.headlightsOn()) {
        if (this.headlightLeft) this.headlightLeft.intensity = 48;
        if (this.headlightRight) this.headlightRight.intensity = 48;
      }
      if (shadowMat) shadowMat.opacity = 0.45;
      if (this.wallMat) this.wallMat.color.set(0x0b1220);
      if (this.ceilingMat) this.ceilingMat.color.set(0x070c16);
      if (this.windowBackingMat) this.windowBackingMat.color.set(0x0f1a2d);
      if (this.baseboardMat) this.baseboardMat.color.set(0x0f172a);
      if (this.mullionMat) this.mullionMat.color.set(0x0f172a);
      if (this.glassWallMat) {
        this.glassWallMat.color.set(0x0c4a6e);
        this.glassWallMat.opacity = 0.34;
      }
      this.ledStripMats.forEach((m) => {
        m.color.set(0x7dd3fc);
        m.emissive.set(0x00d4ff);
        m.emissiveIntensity = 1.8;
      });
    }
    this.floorMat.needsUpdate = true;
  }

  protected retryLoad(): void {
    const car = this.selectedCar();
    const resolvedUrl = resolveCarModel3dUrl(car?.model3dUrl);
    if (resolvedUrl) this.modelCache.evict(resolvedUrl);
    this.loadModelForSelectedCar();
  }

  protected toggleAutoRotate(): void {
    const next = !this.autoRotate();
    this.autoRotate.set(next);
    if (this.controls) {
      this.controls.autoRotate = next;
    }
  }

  protected resetCamera(): void {
    this.activeCameraView.set('exterior');
    if (!this.camera || !this.controls) return;
    this.camera.position.copy(DEFAULT_CAM_POS);
    const heightTarget = this.carModel
      ? Math.max(0.55, new THREE.Box3().setFromObject(this.carModel).getSize(new THREE.Vector3()).y * 0.42)
      : DEFAULT_TARGET.y;
    this.controls.target.copy(this.computeHeroTarget(heightTarget));
    this.controls.update();
  }
}
