"""kitty watcher: keep `kmode auto` in step with the system appearance.

kitty applies only the colours of *-theme.auto.conf when the appearance changes. This
also swaps the mode's image, opacity and blur, by copying modes/<dark|light>.conf to
current-theme.conf and reloading. It checks on focus changes and around each command,
and does nothing unless the mode is `auto`. Loaded by `watcher` in kitty.conf, so it
runs in windows opened after kitty read that line.
"""
import os
import subprocess

from kitty.constants import config_dir
from kitty.fast_data_types import glfw_get_system_color_theme


def _read(name):
    try:
        with open(os.path.join(config_dir, name), encoding="utf-8") as f:
            return f.read()
    except OSError:
        return ""


def sync(boss):
    if _read(".kmode").strip() != "auto":
        return
    mode = "light" if glfw_get_system_color_theme() == "light" else "dark"
    want = _read(f"modes/{mode}.conf")
    if not want or want == _read("current-theme.conf"):
        return
    with open(os.path.join(config_dir, "current-theme.conf"), "w", encoding="utf-8") as f:
        f.write(want)
    # tmux and starship colours; kitty keeps running if this fails.
    try:
        subprocess.Popen([os.path.join(config_dir, "kmode-derive"), mode])
    except OSError:
        pass
    boss.load_config_file()
    # A reload resets the colours of panels with their own mode (`kmode <mode> here`).
    try:
        subprocess.Popen([os.path.join(config_dir, "kmode"), "--repaint"])
    except OSError:
        pass


def on_focus_change(boss, window, data):
    sync(boss)


def on_cmd_startstop(boss, window, data):
    sync(boss)
