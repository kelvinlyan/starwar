import { AudioClip, AudioSource, Node, resources } from 'cc';
import type { Defense, Effect } from './Defense';

const levels = {
    tap: 0.22, deploy: 0.66, upgrade: 0.48, reward: 0.72, burst: 0.16,
    impact: 0.18, notice: 0.57, damage: 0.28, clear: 0.55, lost: 0.5,
    radioDown: 0.22, radioUp: 0.18,
};
type Cue = keyof typeof levels;
const musicVolumes = { home: 0.3, battle: 0.25 };
type MusicScene = keyof typeof musicVolumes;
export type Preferences = { sound: boolean; music: boolean; numbers: boolean };

export class Feedback {
    readonly prefs: Preferences = { sound: true, music: true, numbers: true };
    private source?: AudioSource;
    private musicSource?: AudioSource;
    private musicClips = new Map<MusicScene, AudioClip>();
    private musicScene?: MusicScene;
    private musicSuspended = false;
    private musicPlaying = false;
    private clips = new Map<Cue, AudioClip>();
    private last = new Map<Cue, number>();
    private seen = new WeakSet<Effect>();

    restore(data?: Partial<Preferences>) {
        if (!data) return;
        for (const key of Object.keys(this.prefs) as (keyof Preferences)[]) {
            const value = data[key];
            if (typeof value === 'boolean') this.prefs[key] = value;
        }
        this.refreshMusic();
    }

    load(root: Node) {
        this.source = root.addComponent(AudioSource);
        this.source.playOnAwake = false;
        const musicSource = this.musicSource = root.addComponent(AudioSource);
        musicSource.playOnAwake = false;
        musicSource.loop = true;
        for (const scene of Object.keys(musicVolumes) as MusicScene[]) {
            resources.load('music/' + scene, AudioClip, (error, clip) => {
                if (error || !clip || !musicSource.isValid || this.musicSource !== musicSource) return;
                clip.addRef();
                this.musicClips.set(scene, clip);
                this.refreshMusic();
            });
        }
        // Optional one-shots load independently. A missing audio device never prevents startup.
        for (const key of Object.keys(levels) as Cue[]) {
            resources.load('sfx/' + key, AudioClip, (error, clip) => {
                if (error || !clip || !this.source?.isValid) return;
                clip.addRef();
                this.clips.set(key, clip);
            });
        }
    }

    destroy() {
        const musicSource = this.musicSource;
        this.musicSource = undefined;
        if (musicSource?.isValid && musicSource.clip) {
            musicSource.stop();
            musicSource.clip = null;
        }
        for (const clip of this.musicClips.values()) clip.decRef();
        this.musicClips.clear();
        this.musicPlaying = false;
        this.source = undefined;
        for (const clip of this.clips.values()) clip.decRef();
        this.clips.clear();
    }

    setMusicScene(scene: MusicScene) {
        this.musicScene = scene;
        this.refreshMusic();
    }

    suspendMusic(suspended: boolean) {
        this.musicSuspended = suspended;
        this.refreshMusic();
    }

    refreshMusic() {
        const { musicSource, musicScene } = this;
        if (!musicSource?.isValid || !musicScene) return;
        const clip = this.musicClips.get(musicScene);
        if (musicSource.clip !== (clip ?? null)) {
            if (musicSource.clip) musicSource.stop();
            musicSource.clip = clip ?? null;
            musicSource.volume = musicVolumes[musicScene];
            this.musicPlaying = false;
        }
        const play = !!clip && this.prefs.music && !this.musicSuspended;
        if (play === this.musicPlaying) return;
        this.musicPlaying = play;
        if (play) musicSource.play();
        else musicSource.pause();
    }

    play(key: Cue, gap = 80) {
        const clip = this.clips.get(key);
        if (!this.prefs.sound || !this.source?.isValid || !clip) return;
        const now = Date.now();
        if (now - (this.last.get(key) ?? -Infinity) < gap) return;
        this.last.set(key, now);
        this.source.playOneShot(clip, levels[key]);
    }

    radioKey(down: boolean) {
        // A suspended browser audio context would replay every queued key on the first tap.
        if (typeof navigator !== 'undefined' && navigator.userActivation?.hasBeenActive === false
            && !this.musicSource?.playing) return;
        this.play(down ? 'radioDown' : 'radioUp', 40);
    }

    /** Rate limits use wall time so a faster battle never triples the number of simultaneous sounds. */
    combat(model: Defense) {
        if (!this.prefs.sound || !this.source || model.finished) return;
        let damage = false, impact = false, fire = false;
        for (const effect of model.effects) {
            if (this.seen.has(effect)) continue;
            this.seen.add(effect);
            switch (effect.type) {
                case 'strike': damage = true; break;
                case 'aftershock': case 'cannon': impact = true; break;
                case 'shot': case 'flame': case 'laser': fire = true; break;
            }
        }
        if (damage) this.play('damage', 1100);
        else if (impact) this.play('impact', 600);
        else if (fire) this.play('burst', 380);
    }
}
