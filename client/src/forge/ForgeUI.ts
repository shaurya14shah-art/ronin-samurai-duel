import { ForgeSystem } from './ForgeSystem';
import { mountForge, unmountForge } from './ReactForgeApp';

export class ForgeUI {
    private container: HTMLElement;
    private forgeSystem: ForgeSystem;
    private isOpen: boolean = false;
    private reactRootElement: HTMLElement;

    constructor(forgeSystem: ForgeSystem) {
        this.forgeSystem = forgeSystem;
        
        let rootElement = document.getElementById('react-forge-root');
        if (!rootElement) {
            rootElement = document.createElement('div');
            rootElement.id = 'react-forge-root';
            rootElement.style.position = 'absolute';
            rootElement.style.top = '0';
            rootElement.style.left = '0';
            rootElement.style.width = '100vw';
            rootElement.style.height = '100vh';
            rootElement.style.zIndex = '9999';
            rootElement.style.display = 'none';
            document.body.appendChild(rootElement);
        }
        this.reactRootElement = rootElement;
        
        // Keep a dummy container for compatibility if needed
        let baseContainer = document.getElementById('forge-ui');
        if (!baseContainer) {
            baseContainer = document.createElement('div');
            baseContainer.id = 'forge-ui';
            baseContainer.style.display = 'none';
            document.body.appendChild(baseContainer);
        }
        this.container = baseContainer;
    }

    public open(): void {
        this.isOpen = true;
        this.reactRootElement.style.display = 'block';
        document.exitPointerLock();

        mountForge(this.reactRootElement, (weapon) => {
            // Weapon forged callback
            console.log("Weapon forged:", weapon);
            // Optionally update ForgeSystem state or equip it
            this.close();
        }, () => this.close());
    }

    public close(): void {
        if (!this.isOpen) return;
        this.isOpen = false;
        
        unmountForge();
        this.reactRootElement.style.display = 'none';
        
        document.body.requestPointerLock?.();
    }
    
    public init(): void {
        (window as any).openForgeUI = () => this.open();
    }
    
    public updateStep(step: string): void {}
    
    public update(dt: number): void {}
}
