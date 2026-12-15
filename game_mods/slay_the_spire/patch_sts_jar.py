#!/usr/bin/env python3
"""Patch Slay the Spire (desktop-1.0.jar) with:
  - Configurable gold multiplier, starting potion slots (A11-aware), cards/turn, 3x campfire, unlimited flat shop purge, FTUE off
  - Resizable windowed mode (FitViewport + accurate mouse unprojection & controller cursor projection)

Usage:
    python patch_sts_jar.py /path/to/desktop-1.0.jar
    python patch_sts_jar.py --restore /path/to/desktop-1.0.jar
"""
import base64
import os
import shutil
import struct
import sys
import zipfile

PLAYER_CLASS = "com/megacrit/cardcrawl/characters/AbstractPlayer.class"
LAUNCHER_CLASS = "com/megacrit/cardcrawl/desktop/DesktopLauncher.class"
GAME_CLASS = "com/megacrit/cardcrawl/core/CardCrawlGame.class"
INPUT_CLASS = "com/megacrit/cardcrawl/helpers/input/InputHelper.class"
SHOP_CLASS = "com/megacrit/cardcrawl/shop/ShopScreen.class"
CAMPFIRE_UI_CLASS = "com/megacrit/cardcrawl/rooms/CampfireUI.class"
CAMPFIRE_SLEEP_CLASS = "com/megacrit/cardcrawl/vfx/campfire/CampfireSleepEffect.class"
CAMPFIRE_SMITH_CLASS = "com/megacrit/cardcrawl/vfx/campfire/CampfireSmithEffect.class"
TIP_TRACKER_CLASS = "com/megacrit/cardcrawl/helpers/TipTracker.class"
TOP_PANEL_CLASS = "com/megacrit/cardcrawl/ui/panels/TopPanel.class"
HELPER_CLASS = "sts/GoldMod.class"
HELPER_BYTES = base64.b64decode("yv66vgAAADQC4woAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWCgAIAAkHAAoMAAsADAEAEGphdmEvbGFuZy9TdHJpbmcBAAdpbmRleE9mAQAEKEkpSQoADgAPBwAQDAARABIBAA5qYXZhL2xhbmcvTWF0aAEAA21pbgEABShJSSlJCgAIABQMABUAFgEACXN1YnN0cmluZwEAFihJSSlMamF2YS9sYW5nL1N0cmluZzsKAAgAGAwAGQAaAQAEdHJpbQEAFCgpTGphdmEvbGFuZy9TdHJpbmc7CQAcAB0HAB4MAB8AIAEAC3N0cy9Hb2xkTW9kAQALaW5pdGlhbGl6ZWQBAAFaBwAiAQAnY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9yb29tcy9DYW1wZmlyZVVJCAAkAQAHYnV0dG9ucwoAJgAnBwAoDAApACoBAA9qYXZhL2xhbmcvQ2xhc3MBABBnZXREZWNsYXJlZEZpZWxkAQAtKExqYXZhL2xhbmcvU3RyaW5nOylMamF2YS9sYW5nL3JlZmxlY3QvRmllbGQ7CgAsAC0HAC4MAC8AMAEAF2phdmEvbGFuZy9yZWZsZWN0L0ZpZWxkAQANc2V0QWNjZXNzaWJsZQEABChaKVYJABwAMgwAMwA0AQAUY2FtcGZpcmVCdXR0b25zRmllbGQBABlMamF2YS9sYW5nL3JlZmxlY3QvRmllbGQ7BwA2AQATamF2YS9sYW5nL1Rocm93YWJsZQoAHAA4DAA5ADoBAA5maW5kQ29uZmlnRmlsZQEAECgpTGphdmEvaW8vRmlsZTsIADwBAAdkZWZhdWx0CgA+AD8HAEAMAEEAQgEADGphdmEvaW8vRmlsZQEABmlzRmlsZQEAAygpWgoAPgBEDABFABoBAA9nZXRBYnNvbHV0ZVBhdGgHAEcBABZqYXZhL2lvL0J1ZmZlcmVkUmVhZGVyBwBJAQASamF2YS9pby9GaWxlUmVhZGVyCgBIAEsMAAUATAEAEShMamF2YS9pby9GaWxlOylWCgBGAE4MAAUATwEAEyhMamF2YS9pby9SZWFkZXI7KVYKAEYAUQwAUgAaAQAIcmVhZExpbmUKAAgAVAwAVQBCAQAHaXNFbXB0eQgAVwEAASMKAAgAWQwAWgBbAQAKc3RhcnRzV2l0aAEAFShMamF2YS9sYW5nL1N0cmluZzspWggAXQEAATsIAF8BAAFbCgAIAGEMABUAYgEAFShJKUxqYXZhL2xhbmcvU3RyaW5nOwoAHABkDABlAGYBABJzdHJpcElubGluZUNvbW1lbnQBACYoTGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvU3RyaW5nOwgAaAEAD2dvbGRfbXVsdGlwbGllcgoACABqDABrAFsBABBlcXVhbHNJZ25vcmVDYXNlCgBtAG4HAG8MAHAAcQEAEGphdmEvbGFuZy9Eb3VibGUBAAtwYXJzZURvdWJsZQEAFShMamF2YS9sYW5nL1N0cmluZzspRAZAj0AAAAAAAAkAHAB1DAB2AHcBAAptdWx0aXBsaWVyAQABRAgAeQEAFXN0YXJ0aW5nX3BvdGlvbl9zbG90cwoAewB8BwB9DAB+AH8BABFqYXZhL2xhbmcvSW50ZWdlcgEACHBhcnNlSW50AQAVKExqYXZhL2xhbmcvU3RyaW5nOylJCQAcAIEMAIIAgwEAE3N0YXJ0aW5nUG90aW9uU2xvdHMBAAFJCACFAQAOY2FyZHNfcGVyX3R1cm4JABwAhwwAiACDAQAMY2FyZHNQZXJUdXJuCACKAQANY2FtcGZpcmVfdXNlcwkAHACMDACNAIMBAAxjYW1wZmlyZVVzZXMIAI8BABR1bmxpbWl0ZWRfZmxhdF9wdXJnZQgAkQEABHRydWUIAJMBAAExCgAIAJUMAJYAlwEABmVxdWFscwEAFShMamF2YS9sYW5nL09iamVjdDspWgkAHACZDACaACABABJ1bmxpbWl0ZWRGbGF0UHVyZ2UIAJwBAAVmYWxzZQgAngEAATAIAKABABBkaXNhYmxlX3R1dG9yaWFsCQAcAKIMAKMAIAEAD2Rpc2FibGVUdXRvcmlhbAoARgClDACmAAYBAAVjbG9zZQoANQCoDACpAKoBAA1hZGRTdXBwcmVzc2VkAQAYKExqYXZhL2xhbmcvVGhyb3dhYmxlOylWCgA+AKwMAK0AOgEADWdldFBhcmVudEZpbGUIAK8BAA1zdHNfY2hlYXQubG9nCgA+ALEMAAUAsgEAIyhMamF2YS9pby9GaWxlO0xqYXZhL2xhbmcvU3RyaW5nOylWCgA+ALQMAAUAtQEAFShMamF2YS9sYW5nL1N0cmluZzspVgcAtwEAE2phdmEvaW8vUHJpbnRXcml0ZXIHALkBABJqYXZhL2lvL0ZpbGVXcml0ZXIKALgAuwwABQC8AQASKExqYXZhL2lvL0ZpbGU7WilWCgC2AL4MAAUAvwEAEyhMamF2YS9pby9Xcml0ZXI7KVYHAMEBABdqYXZhL2xhbmcvU3RyaW5nQnVpbGRlcgoAwAADCADEAQAfW1N0UyBNb2QgdjEuOV0gZ29sZF9tdWx0aXBsaWVyPQoAwADGDADHAMgBAAZhcHBlbmQBAC0oTGphdmEvbGFuZy9TdHJpbmc7KUxqYXZhL2xhbmcvU3RyaW5nQnVpbGRlcjsKAMAAygwAxwDLAQAcKEQpTGphdmEvbGFuZy9TdHJpbmdCdWlsZGVyOwgAzQEAGCwgc3RhcnRpbmdfcG90aW9uX3Nsb3RzPQoAwADPDADHANABABwoSSlMamF2YS9sYW5nL1N0cmluZ0J1aWxkZXI7CADSAQARLCBjYXJkc19wZXJfdHVybj0IANQBABAsIGNhbXBmaXJlX3VzZXM9CADWAQAXLCB1bmxpbWl0ZWRfZmxhdF9wdXJnZT0KAMAA2AwAxwDZAQAcKFopTGphdmEvbGFuZy9TdHJpbmdCdWlsZGVyOwgA2wEAEywgZGlzYWJsZV90dXRvcmlhbD0IAN0BAAcgKGZyb20gCADfAQABKQoAwADhDADiABoBAAh0b1N0cmluZwoAtgDkDADlALUBAAdwcmludGxuCgC2AKUIAOgBAA1zdHNfY2hlYXQuaW5pCADqAQAMc3RzX2dvbGQuaW5pCgAmAOwMAO0A7gEAE2dldFByb3RlY3Rpb25Eb21haW4BACIoKUxqYXZhL3NlY3VyaXR5L1Byb3RlY3Rpb25Eb21haW47CgDwAPEHAPIMAPMA9AEAHmphdmEvc2VjdXJpdHkvUHJvdGVjdGlvbkRvbWFpbgEADWdldENvZGVTb3VyY2UBABwoKUxqYXZhL3NlY3VyaXR5L0NvZGVTb3VyY2U7CgD2APcHAPgMAPkA+gEAGGphdmEvc2VjdXJpdHkvQ29kZVNvdXJjZQEAC2dldExvY2F0aW9uAQAQKClMamF2YS9uZXQvVVJMOwoA/AD9BwD+DAD/AQABAAxqYXZhL25ldC9VUkwBAAV0b1VSSQEAECgpTGphdmEvbmV0L1VSSTsKAD4BAgwABQEDAQARKExqYXZhL25ldC9VUkk7KVYKAD4BBQwBBgBCAQALaXNEaXJlY3RvcnkKABwBCAwBCQAGAQAEaW5pdAoADgELDAEMAQ0BAAVyb3VuZAEABChEKUoFAAAAAH////8Df////woAHAESDAETAAwBAAVzY2FsZQkBFQEWBwEXDAEYAIMBADBjb20vbWVnYWNyaXQvY2FyZGNyYXdsL2NoYXJhY3RlcnMvQWJzdHJhY3RQbGF5ZXIBAARnb2xkCQEaARsHARwMAR0AgwEAKWNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvY29yZS9DYXJkQ3Jhd2xHYW1lAQAKZ29sZEdhaW5lZAoADgEfDAEgABIBAANtYXgJARUBIgwBIwCDAQAObWFzdGVySGFuZFNpemUJARUBJQwBJgCDAQAMZ2FtZUhhbmRTaXplCQEVASgMASkBKgEAB3BvdGlvbnMBABVMamF2YS91dGlsL0FycmF5TGlzdDsJASwBLQcBLgwBLwCDAQAvY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9kdW5nZW9ucy9BYnN0cmFjdER1bmdlb24BAA5hc2NlbnNpb25MZXZlbAkBFQExDAEyAIMBAAtwb3Rpb25TbG90cwoBNAE1BwE2DAE3AAYBABNqYXZhL3V0aWwvQXJyYXlMaXN0AQAFY2xlYXIHATkBACljb20vbWVnYWNyaXQvY2FyZGNyYXdsL3BvdGlvbnMvUG90aW9uU2xvdAoBOAE7DAAFATwBAAQoSSlWCgE0AT4MAT8AlwEAA2FkZAoBFQFBDAFCAAYBABVhZGp1c3RQb3Rpb25Qb3NpdGlvbnMEQ/8AAARDmwAABEKIAAAKAA4BRwwAEQFIAQAFKEZGKUYJAUoBSwcBTAwBEwFNAQAkY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9jb3JlL1NldHRpbmdzAQABRgkBLAFPDAFQAVEBAAZwbGF5ZXIBADJMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9jaGFyYWN0ZXJzL0Fic3RyYWN0UGxheWVyOwkBFQFTDAFUAVUBAAptYXN0ZXJEZWNrAQAoTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvY2FyZHMvQ2FyZEdyb3VwOwoBVwFYBwFZDAFaAVsBACZjb20vbWVnYWNyaXQvY2FyZGNyYXdsL2NhcmRzL0NhcmRHcm91cAEAEWdldFB1cmdlYWJsZUNhcmRzAQAqKClMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9jYXJkcy9DYXJkR3JvdXA7CgFXAV0MAV4BXwEAG2dldEdyb3VwV2l0aG91dEJvdHRsZWRDYXJkcwEAUihMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9jYXJkcy9DYXJkR3JvdXA7KUxjb20vbWVnYWNyaXQvY2FyZGNyYXdsL2NhcmRzL0NhcmRHcm91cDsKAVcBYQwBYgFjAQAEc2l6ZQEAAygpSQkBZQFmBwFnDAFoAIMBACZjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3Nob3AvU2hvcFNjcmVlbgEACXB1cmdlQ29zdAoAHAFqDAFrAEIBABpoYXNSZW1vdmFibGVQdXJnZWFibGVDYXJkcwkBZQFtDAFuACABAA5wdXJnZUF2YWlsYWJsZQkBLAFwDAFxAXIBAApzaG9wU2NyZWVuAQAoTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvc2hvcC9TaG9wU2NyZWVuOwkAIQF0DAF1ACABAAZoaWRkZW4JABwBdwwBeACDAQAQY2FtcGZpcmVVc2VzTGVmdAkAHAF6DAF7AIMBABBjYW1wZmlyZVVzZXNEb25lCQAcAX0MAX4AIAEAFWNhbXBmaXJlUGVuZGluZ1Jlb3BlbgkAHAGADAGBAIMBABRsYXN0Q2FtcGZpcmVEZWNrU2l6ZQkAHAGDDAGEAYUBABZVUEdSQURFRF9TTUlUSF9FRkZFQ1RTAQAPTGphdmEvdXRpbC9TZXQ7CwGHATUHAYgBAA1qYXZhL3V0aWwvU2V0CgEsAYoMAYsBjAEAC2dldEN1cnJSb29tAQAtKClMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9yb29tcy9BYnN0cmFjdFJvb207BwGOAQAlY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9yb29tcy9SZXN0Um9vbQoBjQGQDAGRAAYBAAxjdXRGaXJlU291bmQKACwBkwwBlAGVAQADZ2V0AQAmKExqYXZhL2xhbmcvT2JqZWN0OylMamF2YS9sYW5nL09iamVjdDsKAVcBlwwBmAFbAQASZ2V0VXBncmFkYWJsZUNhcmRzCAGaAQAFTWlkYXMKAZwBnQcBngwBnwBbAQAoY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9oZWxwZXJzL01vZEhlbHBlcgEADGlzTW9kRW5hYmxlZAoBNAGhDAGiAaMBAAhpdGVyYXRvcgEAFigpTGphdmEvdXRpbC9JdGVyYXRvcjsLAaUBpgcBpwwBqABCAQASamF2YS91dGlsL0l0ZXJhdG9yAQAHaGFzTmV4dAsBpQGqDAGrAawBAARuZXh0AQAUKClMamF2YS9sYW5nL09iamVjdDsHAa4BADljb20vbWVnYWNyaXQvY2FyZGNyYXdsL3VpL2NhbXBmaXJlL0Fic3RyYWN0Q2FtcGZpcmVPcHRpb24HAbABAC5jb20vbWVnYWNyaXQvY2FyZGNyYXdsL3VpL2NhbXBmaXJlL1NtaXRoT3B0aW9uCQEVAbIMAbMBKgEABnJlbGljcwcBtQEAK2NvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvcmVsaWNzL0Fic3RyYWN0UmVsaWMKAbQBtwwBuAG5AQAUY2FuVXNlQ2FtcGZpcmVPcHRpb24BAD4oTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvdWkvY2FtcGZpcmUvQWJzdHJhY3RDYW1wZmlyZU9wdGlvbjspWgkBrQG7DAG8ACABAAZ1c2FibGUKAa8BvgwBvwAwAQAPdXBkYXRlVXNhYmlsaXR5CQGNAcEMAcIBwwEACmNhbXBmaXJlVUkBAClMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9yb29tcy9DYW1wZmlyZVVJOwkBLAHFDAHGACABAAppc1NjcmVlblVwCQHIAckHAcoMAcsBzAEAM2NvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvcm9vbXMvQWJzdHJhY3RSb29tJFJvb21QaGFzZQEACklOQ09NUExFVEUBADVMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9yb29tcy9BYnN0cmFjdFJvb20kUm9vbVBoYXNlOwkBzgHPBwHQDAHRAcwBACljb20vbWVnYWNyaXQvY2FyZGNyYXdsL3Jvb21zL0Fic3RyYWN0Um9vbQEABXBoYXNlCgAcAdMMAdQB1QEAFnJlZnJlc2hDYW1wZmlyZUJ1dHRvbnMBACwoTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvcm9vbXMvQ2FtcGZpcmVVSTspWgkByAHXDAHYAcwBAAhDT01QTEVURQoAIQHaDAHbAAYBAAZyZW9wZW4LAYcBPgoBjQHeDAHfAAYBAAZmYWRlSW4LAYcB4QwB4gCXAQAGcmVtb3ZlCgAcAeQMAeUABgEAEm9uQ2FtcGZpcmVDb21wbGV0ZQkAIQHnDAHoAekBAAt0b3VjaE9wdGlvbgEAO0xjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3VpL2NhbXBmaXJlL0Fic3RyYWN0Q2FtcGZpcmVPcHRpb247CQAhAesMAewAIAEAEXNvbWV0aGluZ1NlbGVjdGVkCQEsAe4MAe8B8AEAC292ZXJsYXlNZW51AQApTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvY29yZS9PdmVybGF5TWVudTsJAfIB8wcB9AwB9QH2AQAnY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9jb3JlL092ZXJsYXlNZW51AQANcHJvY2VlZEJ1dHRvbgEAMUxjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3VpL2J1dHRvbnMvUHJvY2VlZEJ1dHRvbjsKAfgB+QcB+gwB+wAGAQAvY29tL21lZ2Fjcml0L2NhcmRjcmF3bC91aS9idXR0b25zL1Byb2NlZWRCdXR0b24BAA1oaWRlSW5zdGFudGx5CQFXAf0MAf4BKgEABWdyb3VwCgE0AWEJAgECAgcCAwwCBAIFAQApY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9oZWxwZXJzL1RpcFRyYWNrZXIBAAR0aXBzAQATTGphdmEvdXRpbC9IYXNoTWFwOwkAHAIHDAIIAgkBAAlGVFVFX0tFWVMBABNbTGphdmEvbGFuZy9TdHJpbmc7CQILAgwHAg0MAg4CDwEAEWphdmEvbGFuZy9Cb29sZWFuAQAEVFJVRQEAE0xqYXZhL2xhbmcvQm9vbGVhbjsKAhECEgcCEwwCFAIVAQARamF2YS91dGlsL0hhc2hNYXABAANwdXQBADgoTGphdmEvbGFuZy9PYmplY3Q7TGphdmEvbGFuZy9PYmplY3Q7KUxqYXZhL2xhbmcvT2JqZWN0OwkCAQIXDAIYAIMBABBlbmVyZ3lVc2VDb3VudGVyCQIBAhoMAhsAgwEADHJlbGljQ291bnRlcgkBSgIdDAIeAIMBAANNX1cJAUoCIAwCIQCDAQADTV9ICQEaAiMMAiQCJQEACHZpZXdwb3J0AQAtTGNvbS9iYWRsb2dpYy9nZHgvdXRpbHMvdmlld3BvcnQvRml0Vmlld3BvcnQ7CQFKAicMAigAgwEABVdJRFRICQFKAioMAisAgwEABkhFSUdIVAoCLQIuBwIvDAIwAjEBACtjb20vYmFkbG9naWMvZ2R4L3V0aWxzL3ZpZXdwb3J0L0ZpdFZpZXdwb3J0AQANZ2V0V29ybGRXaWR0aAEAAygpRgoCLQIzDAI0AjEBAA5nZXRXb3JsZEhlaWdodAoCLQI2DAI3AjgBAAxzZXRXb3JsZFNpemUBAAUoRkYpVgoCLQI6DAI7AjwBAAlnZXRDYW1lcmEBACQoKUxjb20vYmFkbG9naWMvZ2R4L2dyYXBoaWNzL0NhbWVyYTsJAj4CPwcCQAwCQQJCAQAgY29tL2JhZGxvZ2ljL2dkeC9ncmFwaGljcy9DYW1lcmEBAAhwb3NpdGlvbgEAH0xjb20vYmFkbG9naWMvZ2R4L21hdGgvVmVjdG9yMzsKAkQCRQcCRgwCRwJIAQAdY29tL2JhZGxvZ2ljL2dkeC9tYXRoL1ZlY3RvcjMBAANzZXQBACQoRkZGKUxjb20vYmFkbG9naWMvZ2R4L21hdGgvVmVjdG9yMzsKAi0CSgwCSwJMAQAGdXBkYXRlAQAGKElJWilWCQJOAk8HAlAMAlECUgEAFGNvbS9iYWRsb2dpYy9nZHgvR2R4AQAFaW5wdXQBABhMY29tL2JhZGxvZ2ljL2dkeC9JbnB1dDsKAi0CVAwCVQFjAQAOZ2V0U2NyZWVuV2lkdGgKAi0CVwwCWAFjAQAPZ2V0U2NyZWVuSGVpZ2h0CgItAloMAlsBYwEACmdldFNjcmVlblgKAi0CXQwCXgFjAQAKZ2V0U2NyZWVuWQkAHAJgDAJhAmIBAAlUTVBfTU9VU0UBAB9MY29tL2JhZGxvZ2ljL2dkeC9tYXRoL1ZlY3RvcjI7CwJkAmUHAmYMAmcBYwEAFmNvbS9iYWRsb2dpYy9nZHgvSW5wdXQBAARnZXRYCwJkAmkMAmoBYwEABGdldFkKAmwCbQcCbgwCRwJvAQAdY29tL2JhZGxvZ2ljL2dkeC9tYXRoL1ZlY3RvcjIBACMoRkYpTGNvbS9iYWRsb2dpYy9nZHgvbWF0aC9WZWN0b3IyOwoCLQJxDAJyAnMBAAl1bnByb2plY3QBAEAoTGNvbS9iYWRsb2dpYy9nZHgvbWF0aC9WZWN0b3IyOylMY29tL2JhZGxvZ2ljL2dkeC9tYXRoL1ZlY3RvcjI7CQJsAnUMAnYBTQEAAXgKAA4CeAwBDAJ5AQAEKEYpSQkCbAJ7DAJ8AU0BAAF5CQJ+An8HAoAMAoEAgwEAMGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvaGVscGVycy9pbnB1dC9JbnB1dEhlbHBlcgEAAm1YCQJ+AoMMAoQAgwEAAm1ZCQJOAoYMAocCiAEACGdyYXBoaWNzAQAbTGNvbS9iYWRsb2dpYy9nZHgvR3JhcGhpY3M7CwKKAosHAowMAo0BYwEAGWNvbS9iYWRsb2dpYy9nZHgvR3JhcGhpY3MBAAlnZXRIZWlnaHQJABwCjwwCkAJiAQAKVE1QX0NVUlNPUgoCLQKSDAKTAnMBAAdwcm9qZWN0CwJkApUMApYClwEAEXNldEN1cnNvclBvc2l0aW9uAQAFKElJKVYGQBQAAAAAAAAKAmwAAwcCnAEAFWphdmEvdXRpbC9XZWFrSGFzaE1hcAoCmwADCgKfAqAHAqEMAqICowEAFWphdmEvdXRpbC9Db2xsZWN0aW9ucwEADW5ld1NldEZyb21NYXABACAoTGphdmEvdXRpbC9NYXA7KUxqYXZhL3V0aWwvU2V0OwoCnwKlDAKmAqcBAA9zeW5jaHJvbml6ZWRTZXQBACAoTGphdmEvdXRpbC9TZXQ7KUxqYXZhL3V0aWwvU2V0OwgCqQEAB05PX0ZUVUUIAqsBAApDT01CQVRfVElQCAKtAQAJQkxPQ0sgVElQCAKvAQAJUE9XRVJfVElQCAKxAQALTV9QT1dFUl9USVAIArMBAA5FTkVSR1lfVVNFX1RJUAgCtQEAC1NIVUZGTEVfVElQCAK3AQAKUE9USU9OX1RJUAgCuQEAD0NBUkRfUkVXQVJEX1RJUAgCuwEACklOVEVOVF9USVAIAr0BAAlSRUxJQ19USVABAAtNT0RfVkVSU0lPTgEAEkxqYXZhL2xhbmcvU3RyaW5nOwEADUNvbnN0YW50VmFsdWUIAsIBAAMxLjkBAAlTaWduYXR1cmUBAEpMamF2YS91dGlsL1NldDxMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC92ZngvY2FtcGZpcmUvQ2FtcGZpcmVTbWl0aEVmZmVjdDs+OwEABENvZGUBAA9MaW5lTnVtYmVyVGFibGUBAA1TdGFja01hcFRhYmxlBwIJAQAOc2NhbGVGb3JQbGF5ZXIBADYoTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvY2hhcmFjdGVycy9BYnN0cmFjdFBsYXllcjtJKUkBAAxvbkluaXRQbGF5ZXIBADUoTGNvbS9tZWdhY3JpdC9jYXJkY3Jhd2wvY2hhcmFjdGVycy9BYnN0cmFjdFBsYXllcjspVgEADWNvbXB1dGVGbG9vclgBAAQoRilGAQAKb25TaG9wSW5pdAEAKyhMY29tL21lZ2Fjcml0L2NhcmRjcmF3bC9zaG9wL1Nob3BTY3JlZW47KVYBAAtvblB1cmdlQ29zdAEAC29uUHVyZ2VEb25lAQAOb25DYW1wZmlyZUluaXQBABRvbkNhbXBmaXJlU2xlZXBTdGFydAEAF29uQ2FtcGZpcmVTbWl0aFVwZ3JhZGVkAQA8KExjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3ZmeC9jYW1wZmlyZS9DYW1wZmlyZVNtaXRoRWZmZWN0OylWAQAXb25DYW1wZmlyZVNtaXRoQ29tcGxldGUBABBvbkNhbXBmaXJlVXBkYXRlAQAsKExjb20vbWVnYWNyaXQvY2FyZGNyYXdsL3Jvb21zL0NhbXBmaXJlVUk7KVYBABNvblRpcFRyYWNrZXJSZWZyZXNoAQAIb25SZXNpemUBAAhmaXhNb3VzZQEAHShMY29tL2JhZGxvZ2ljL2dkeC9JbnB1dDtJSSlWAQAIPGNsaW5pdD4BAApTb3VyY2VGaWxlAQAMR29sZE1vZC5qYXZhAQAMSW5uZXJDbGFzc2VzAQAJUm9vbVBoYXNlADEAHAACAAAAEQAZAr4CvwABAsAAAAACAsEASgB2AHcAAABKAIIAgwAAAEoAiACDAAAASgCNAIMAAABKAJoAIAAAAEoAowAgAAAASgF4AIMAAABKAXsAgwAAAEoBfgAgAAAASgGBAIMAAAAKAB8AIAAAABoCYQJiAAAAGgKQAmIAAAAKADMANAAAABoBhAGFAAECwwAAAAICxAAaAggCCQAAABgAAQAFAAYAAQLFAAAAHQABAAEAAAAFKrcAAbEAAAABAsYAAAAGAAEAAAAkAAoAZQBmAAECxQAAAJMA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")


# Exact JVM instruction byte lengths for fixed-length opcodes (0x00..0xC9, excluding AA/AB/C4)
_JVM_INSN_LEN = {
    **{op: 1 for op in (
        0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0x0C, 0x0D, 0x0E, 0x0F,
        0x1A, 0x1B, 0x1C, 0x1D, 0x1E, 0x1F, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x29,
        0x2A, 0x2B, 0x2C, 0x2D, 0x2E, 0x2F, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x3B, 0x3C, 0x3D, 0x3E,
        0x3F, 0x40, 0x41, 0x42, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4A, 0x4B, 0x4C, 0x4D, 0x4E,
        0x4F, 0x50, 0x51, 0x52, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5A, 0x5B, 0x5C, 0x5D, 0x5E,
        0x5F, 0x60, 0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6A, 0x6B, 0x6C, 0x6D, 0x6E,
        0x6F, 0x70, 0x71, 0x72, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7A, 0x7B, 0x7C, 0x7D, 0x7E,
        0x7F, 0x80, 0x81, 0x82, 0x83, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8A, 0x8B, 0x8C, 0x8D, 0x8E, 0x8F,
        0x90, 0x91, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0xAC, 0xAD, 0xAE, 0xAF, 0xB0, 0xB1, 0xBE,
        0xBF, 0xC2, 0xC3,
    )},
    **{op: 2 for op in (0x10, 0x12, 0x15, 0x16, 0x17, 0x18, 0x19, 0x36, 0x37, 0x38, 0x39, 0x3A, 0xA9, 0xBC)},
    **{op: 3 for op in (
        0x11, 0x13, 0x14, 0x84, 0x99, 0x9A, 0x9B, 0x9C, 0x9D, 0x9E, 0x9F, 0xA0, 0xA1, 0xA2, 0xA3, 0xA4,
        0xA5, 0xA6, 0xA7, 0xA8, 0xB2, 0xB3, 0xB4, 0xB5, 0xB6, 0xB7, 0xB8, 0xBB, 0xBD, 0xC0, 0xC1, 0xC6, 0xC7,
    )},
    0xC5: 4,
    **{op: 5 for op in (0xB9, 0xBA, 0xC8, 0xC9)},
}


def _jvm_insn_size(code: bytes, pc: int) -> int:
    op = code[pc]
    if op in _JVM_INSN_LEN:
        return _JVM_INSN_LEN[op]
    if op == 0xAA:  # tableswitch
        aligned = (pc + 4) & ~3
        low, high = struct.unpack_from(">ii", code, aligned + 4)
        return (aligned - pc) + 12 + (high - low + 1) * 4
    if op == 0xAB:  # lookupswitch
        aligned = (pc + 4) & ~3
        npairs = struct.unpack_from(">i", code, aligned + 4)[0]
        return (aligned - pc) + 8 + npairs * 8
    if op == 0xC4:  # wide
        return 6 if code[pc + 1] == 0x84 else 4
    raise ValueError(f"Unknown JVM opcode {op:#x} at pc={pc}")


def parse_cp(data, off, cp_count):
    entries = [None]  # 1-indexed
    i = 1
    while i < cp_count:
        tag = data[off]
        start = off
        off += 1
        if tag == 1:  # Utf8
            ln = struct.unpack_from(">H", data, off)[0]
            off += 2 + ln
            entries.append((tag, data[start:off], data[start + 3:off].decode("utf-8", "replace")))
        elif tag in (3, 4):
            off += 4
            entries.append((tag, data[start:off], None))
        elif tag in (5, 6):
            off += 8
            entries.append((tag, data[start:off], None))
            entries.append(None)
            i += 1
        elif tag in (7, 8, 16, 19, 20):
            off += 2
            entries.append((tag, data[start:off], None))
        elif tag in (9, 10, 11, 12, 17, 18):
            off += 4
            entries.append((tag, data[start:off], None))
        elif tag == 15:
            off += 3
            entries.append((tag, data[start:off], None))
        else:
            raise ValueError(f"Unknown constant pool tag {tag} at {start}")
        i += 1
    return entries, off


def _append_methodref(new_cp_bytes, next_idx, cls_name, method_name, method_desc):
    def add_utf8(s):
        nonlocal next_idx
        b = s.encode("utf-8")
        new_cp_bytes.extend(struct.pack(">BH", 1, len(b)) + b)
        idx = next_idx
        next_idx += 1
        return idx

    def add_class(name_idx):
        nonlocal next_idx
        new_cp_bytes.extend(struct.pack(">BH", 7, name_idx))
        idx = next_idx
        next_idx += 1
        return idx

    def add_nat(name_idx, desc_idx):
        nonlocal next_idx
        new_cp_bytes.extend(struct.pack(">BHH", 12, name_idx, desc_idx))
        idx = next_idx
        next_idx += 1
        return idx

    def add_methodref(cls_idx, nat_idx):
        nonlocal next_idx
        new_cp_bytes.extend(struct.pack(">BHH", 10, cls_idx, nat_idx))
        idx = next_idx
        next_idx += 1
        return idx

    u_cls = add_utf8(cls_name)
    u_name = add_utf8(method_name)
    u_desc = add_utf8(method_desc)
    c_idx = add_class(u_cls)
    nat_idx = add_nat(u_name, u_desc)
    mref_idx = add_methodref(c_idx, nat_idx)
    return mref_idx, next_idx


def _skip_header_and_fields(cls_bytes, off):
    head_start = off
    off += 6  # access, this, super
    if_count = struct.unpack_from(">H", cls_bytes, off)[0]
    off += 2 + 2 * if_count
    fields_count = struct.unpack_from(">H", cls_bytes, off)[0]
    off += 2
    for _ in range(fields_count):
        off += 6
        ac = struct.unpack_from(">H", cls_bytes, off)[0]
        off += 2
        for _ in range(ac):
            _, alen = struct.unpack_from(">HI", cls_bytes, off)
            off += 6 + alen
    return cls_bytes[head_start:off], off


def _append_before_final_return(adata: bytes, cp: list, suffix: bytes, min_stack: int = 0) -> bytes:
    max_stack, max_locals, code_len = struct.unpack_from(">HHI", adata, 0)
    orig_code = adata[8:8 + code_len]
    assert orig_code[-1] == 0xB1, "Expected method to end with return (0xB1)"
    new_code = orig_code[:-1] + suffix
    delta = len(suffix) - 1
    if max_stack < min_stack:
        max_stack = min_stack

    pos = 8 + code_len
    ex_len = struct.unpack_from(">H", adata, pos)[0]
    ex_bytes = adata[pos + 2:pos + 2 + ex_len * 8]
    pos += 2 + ex_len * 8
    sub_count = struct.unpack_from(">H", adata, pos)[0]
    pos += 2
    new_subs = bytearray()
    for _ in range(sub_count):
        sname_idx, slen = struct.unpack_from(">HI", adata, pos)
        sname = cp[sname_idx][2]
        sdata = bytearray(adata[pos + 6:pos + 6 + slen])
        pos += 6 + slen
        if sname == "LocalVariableTable":
            cnt = struct.unpack_from(">H", sdata, 0)[0]
            for k in range(cnt):
                sp, ln = struct.unpack_from(">HH", sdata, 2 + k * 10)
                if sp + ln >= code_len:
                    struct.pack_into(">HH", sdata, 2 + k * 10, sp, ln + delta)
        new_subs.extend(struct.pack(">HI", sname_idx, len(sdata)) + sdata)

    return (
        struct.pack(">HHI", max_stack, max_locals, len(new_code))
        + new_code
        + struct.pack(">H", ex_len)
        + ex_bytes
        + struct.pack(">H", sub_count)
        + new_subs
    )


def patch_abstract_player_class(cls_bytes):
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE, "Not a valid Java class file"
    cp, off = parse_cp(cls_bytes, 10, cp_count)

    for e in cp:
        if e and e[0] == 1 and e[2] == "scaleForPlayer":
            return None  # Already patched

    new_cp_bytes = bytearray(cls_bytes[10:off])
    mref_scale, next_idx = _append_methodref(
        new_cp_bytes, cp_count, "sts/GoldMod", "scaleForPlayer", "(Lcom/megacrit/cardcrawl/characters/AbstractPlayer;I)I"
    )
    mref_init, next_idx = _append_methodref(
        new_cp_bytes, next_idx, "sts/GoldMod", "onInitPlayer", "(Lcom/megacrit/cardcrawl/characters/AbstractPlayer;)V"
    )

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)

    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    patched_gold = False
    patched_init = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name = cp[name_idx][2]
        m_desc = cp[desc_idx][2]
        off += 8
        is_gold = (m_name == "gainGold" and m_desc == "(I)V")
        is_init = (m_name == "initializeClass" and m_desc.endswith(")V"))
        body.extend(cls_bytes[m_start:off])

        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = cls_bytes[off + 6:off + 6 + alen]
            off += 6 + alen

            if is_gold and aname == "Code":
                max_stack, max_locals, code_len = struct.unpack_from(">HHI", adata, 0)
                orig_code = adata[8:8 + code_len]
                prefix = struct.pack(">BBBHB", 0x2A, 0x1B, 0xB8, mref_scale, 0x3C)  # aload_0; iload_1; invokestatic; istore_1
                delta = len(prefix)  # 6
                new_code = prefix + orig_code
                if max_stack < 2:
                    max_stack = 2

                pos = 8 + code_len
                ex_len = struct.unpack_from(">H", adata, pos)[0]
                pos += 2
                new_ex = bytearray()
                for _ in range(ex_len):
                    sp, ep, hp, ct = struct.unpack_from(">HHHH", adata, pos)
                    pos += 8
                    new_ex.extend(struct.pack(">HHHH", sp + delta, ep + delta, hp + delta, ct))

                sub_count = struct.unpack_from(">H", adata, pos)[0]
                pos += 2
                new_subs = bytearray()
                for _ in range(sub_count):
                    sname_idx, slen = struct.unpack_from(">HI", adata, pos)
                    sname = cp[sname_idx][2]
                    sdata = bytearray(adata[pos + 6:pos + 6 + slen])
                    pos += 6 + slen

                    if sname == "LineNumberTable":
                        cnt = struct.unpack_from(">H", sdata, 0)[0]
                        for k in range(cnt):
                            pc, ln = struct.unpack_from(">HH", sdata, 2 + k * 4)
                            struct.pack_into(">HH", sdata, 2 + k * 4, pc + delta if pc > 0 else 0, ln)
                    elif sname == "LocalVariableTable":
                        cnt = struct.unpack_from(">H", sdata, 0)[0]
                        for k in range(cnt):
                            sp, ln = struct.unpack_from(">HH", sdata, 2 + k * 10)
                            if sp == 0:
                                struct.pack_into(">HH", sdata, 2 + k * 10, 0, ln + delta)
                            else:
                                struct.pack_into(">HH", sdata, 2 + k * 10, sp + delta, ln)
                    elif sname == "StackMapTable":
                        cnt = struct.unpack_from(">H", sdata, 0)[0]
                        if cnt > 0:
                            ft = sdata[2]
                            if ft < 64:
                                new_ft = ft + delta
                                if new_ft < 64:
                                    sdata[2] = new_ft
                                else:
                                    sdata[2:3] = struct.pack(">BH", 251, new_ft)
                            elif 64 <= ft < 128:
                                new_off = (ft - 64) + delta
                                if new_off < 64:
                                    sdata[2] = 64 + new_off
                                else:
                                    sdata[2:3] = struct.pack(">BH", 247, new_off)
                            elif ft in (247, 248, 249, 250, 251, 252, 253, 254, 255):
                                cur_off = struct.unpack_from(">H", sdata, 3)[0]
                                struct.pack_into(">H", sdata, 3, cur_off + delta)

                    new_subs.extend(struct.pack(">HI", sname_idx, len(sdata)) + sdata)

                new_code_attr = (
                    struct.pack(">HHI", max_stack, max_locals, len(new_code))
                    + new_code
                    + struct.pack(">H", ex_len)
                    + new_ex
                    + struct.pack(">H", sub_count)
                    + new_subs
                )
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                patched_gold = True
            elif is_init and aname == "Code":
                suffix = struct.pack(">BBHB", 0x2A, 0xB8, mref_init, 0xB1)
                new_code_attr = _append_before_final_return(adata, cp, suffix, min_stack=1)
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                patched_init = True
            else:
                body.extend(struct.pack(">HI", aname_idx, alen) + adata)

    assert patched_gold, "Could not find AbstractPlayer.gainGold(I)V"
    assert patched_init, "Could not find AbstractPlayer.initializeClass(...)V"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_desktop_launcher_class(cls_bytes):
    """Set LwjglApplicationConfiguration.resizable = true (iconst_0 -> iconst_1)."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)

    resizable_fref = None
    for idx in range(1, len(cp)):
        e = cp[idx]
        if e and e[0] == 9:
            cls_idx, nat_idx = struct.unpack_from(">HH", e[1], 1)
            cname_idx = struct.unpack_from(">H", cp[cls_idx][1], 1)[0]
            fname_idx, fdesc_idx = struct.unpack_from(">HH", cp[nat_idx][1], 1)
            if (cp[cname_idx][2] == "com/badlogic/gdx/backends/lwjgl/LwjglApplicationConfiguration"
                    and cp[fname_idx][2] == "resizable" and cp[fdesc_idx][2] == "Z"):
                resizable_fref = idx
                break
    assert resizable_fref is not None, "Could not find LwjglApplicationConfiguration.resizable Fieldref"

    target_pat = struct.pack(">BBH", 0x03, 0xB5, resizable_fref)
    already_pat = struct.pack(">BBH", 0x04, 0xB5, resizable_fref)
    out = bytearray(cls_bytes)
    pos = out.find(target_pat, off)
    if pos == -1:
        if out.find(already_pat, off) != -1:
            return None
        raise AssertionError("Could not find `config.resizable = false` bytecode")
    out[pos] = 0x04
    return bytes(out)


def patch_card_crawl_game_class(cls_bytes):
    """Replace empty CardCrawlGame.resize(II)V with `GoldMod.onResize(w, h); return;`."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)

    for e in cp:
        if e and e[0] == 1 and e[2] == "onResize":
            if any(x and x[0] == 1 and x[2] == "sts/GoldMod" for x in cp):
                return None

    new_cp_bytes = bytearray(cls_bytes[10:off])
    mref_idx, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "onResize", "(II)V")

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)

    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    patched = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name = cp[name_idx][2]
        m_desc = cp[desc_idx][2]
        off += 8
        is_target = (m_name == "resize" and m_desc == "(II)V")
        body.extend(cls_bytes[m_start:off])

        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = cls_bytes[off + 6:off + 6 + alen]
            off += 6 + alen

            if is_target and aname == "Code":
                max_stack, max_locals, code_len = struct.unpack_from(">HHI", adata, 0)
                new_code = struct.pack(">BBBHB", 0x1B, 0x1C, 0xB8, mref_idx, 0xB1)
                new_code_attr = (
                    struct.pack(">HHI", max(max_stack, 2), max(max_locals, 3), len(new_code))
                    + new_code
                    + struct.pack(">HH", 0, 0)
                )
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                patched = True
            else:
                body.extend(struct.pack(">HI", aname_idx, alen) + adata)

    assert patched, "Could not find CardCrawlGame.resize(II)V"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_input_helper_class(cls_bytes):
    """Append `GoldMod.fixMouse()` right before the final `return` of InputHelper.updateFirst()V."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)

    for e in cp:
        if e and e[0] == 1 and e[2] == "fixMouse":
            return None

    new_cp_bytes = bytearray(cls_bytes[10:off])
    mref_idx, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "fixMouse", "()V")

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)

    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    patched = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name = cp[name_idx][2]
        m_desc = cp[desc_idx][2]
        off += 8
        is_target = (m_name == "updateFirst" and m_desc == "()V")
        body.extend(cls_bytes[m_start:off])

        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = cls_bytes[off + 6:off + 6 + alen]
            off += 6 + alen

            if is_target and aname == "Code":
                suffix = struct.pack(">BHB", 0xB8, mref_idx, 0xB1)
                new_code_attr = _append_before_final_return(adata, cp, suffix)
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                patched = True
            else:
                body.extend(struct.pack(">HI", aname_idx, alen) + adata)

    assert patched, "Could not find InputHelper.updateFirst()V"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def _find_cp_ref(cp, tag, cls_name, mem_name, mem_desc):
    for idx in range(1, len(cp)):
        e = cp[idx]
        if e and e[0] == tag:
            c_idx, nat_idx = struct.unpack_from(">HH", e[1], 1)
            cname = cp[struct.unpack_from(">H", cp[c_idx][1], 1)[0]][2]
            n_idx, d_idx = struct.unpack_from(">HH", cp[nat_idx][1], 1)
            if cname == cls_name and cp[n_idx][2] == mem_name and cp[d_idx][2] == mem_desc:
                return idx
    return None


def patch_cursor_position_calls(cls_bytes):
    """Replace 5-byte `invokeinterface Input.setCursorPosition:(II)V` with 5-byte `invokestatic GoldMod.setCursorPosition:(LInput;II)V; nop; nop`."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    if magic != 0xCAFEBABE:
        return None
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    imref = _find_cp_ref(cp, 11, "com/badlogic/gdx/Input", "setCursorPosition", "(II)V")
    if imref is None:
        return None

    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_set, next_idx = _append_methodref(
        new_cp_bytes, cp_count, "sts/GoldMod", "setCursorPosition", "(Lcom/badlogic/gdx/Input;II)V"
    )
    repl = struct.pack(">BHBB", 0xB8, m_set, 0x00, 0x00)

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)

    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    replaced_sites = 0

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = bytearray(cls_bytes[off + 6:off + 6 + alen])
            off += 6 + alen
            if aname == "Code":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = bytes(adata[8:8 + code_len])
                pc = 0
                while pc < code_len:
                    ilen = _jvm_insn_size(code, pc)
                    if code[pc] == 0xB9 and struct.unpack_from(">HBB", code, pc + 1) == (imref, 3, 0):
                        adata[8 + pc:8 + pc + 5] = repl
                        replaced_sites += 1
                    pc += ilen
                assert pc == code_len, "JVM instruction boundary mismatch"
            body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)

    if replaced_sites == 0:
        return None
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_shop_screen_class(cls_bytes):
    """Hook ShopScreen.init() (pre-mod cost clamp + 0-card check), purgeCard() (flat price), and updatePurge() (unlimited removal)."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    for e in cp:
        if e and e[0] == 1 and e[2] == "onShopInit":
            return None

    f_shop = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/dungeons/AbstractDungeon", "shopScreen", "Lcom/megacrit/cardcrawl/shop/ShopScreen;")
    f_avail = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/shop/ShopScreen", "purgeAvailable", "Z")
    assert f_shop is not None and f_avail is not None

    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_init, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "onShopInit", "(Lcom/megacrit/cardcrawl/shop/ShopScreen;)V")
    m_cost, next_idx = _append_methodref(new_cp_bytes, next_idx, "sts/GoldMod", "onPurgeCost", "(I)I")
    m_done, next_idx = _append_methodref(new_cp_bytes, next_idx, "sts/GoldMod", "onPurgeDone", "()V")

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)

    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    p_init = p_cost = p_done = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name, m_desc = cp[name_idx][2], cp[desc_idx][2]
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = bytearray(cls_bytes[off + 6:off + 6 + alen])
            off += 6 + alen
            if aname == "Code" and m_name == "init" and m_desc.startswith("(Ljava/util/ArrayList;"):
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = adata[8:8 + code_len]
                pat = struct.pack(">BBBH", 0x2A, 0x04, 0xB5, f_avail)  # aload_0; iconst_1; putfield purgeAvailable (5 bytes)
                idx = code.find(pat)
                assert idx != -1, "Could not find `this.purgeAvailable = true` in ShopScreen.init"
                adata[8 + idx:8 + idx + 5] = struct.pack(">BBHB", 0x2A, 0xB8, m_init, 0x00)
                p_init = True
            elif aname == "Code" and m_name == "purgeCard" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = adata[8:8 + code_len]
                pat = bytes([0x10, 25, 0x60])  # bipush 25; iadd (3 bytes)
                idx = code.find(pat)
                assert idx != -1, "Could not find `bipush 25; iadd` in ShopScreen.purgeCard"
                adata[8 + idx:8 + idx + 3] = struct.pack(">BH", 0xB8, m_cost)
                p_cost = True
            elif aname == "Code" and m_name == "updatePurge" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = adata[8:8 + code_len]
                pat = struct.pack(">BHBBH", 0xB2, f_shop, 0x03, 0xB5, f_avail)  # 7 bytes
                idx = code.find(pat)
                assert idx != -1, "Could not find `shopScreen.purgeAvailable = false` in ShopScreen.updatePurge"
                adata[8 + idx:8 + idx + 7] = struct.pack(">BHBBBB", 0xB8, m_done, 0, 0, 0, 0)
                p_done = True
            body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)

    assert p_init and p_cost and p_done, "Failed to patch ShopScreen"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_campfire_ui_class(cls_bytes):
    """Hook CampfireUI.<init>() (`onCampfireInit`) and CampfireUI.update() (`onCampfireUpdate`)."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    for e in cp:
        if e and e[0] == 1 and e[2] == "onCampfireInit":
            return None

    f_hidden = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/rooms/CampfireUI", "hidden", "Z")
    assert f_hidden is not None
    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_init, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "onCampfireInit", "()V")
    m_upd, next_idx = _append_methodref(
        new_cp_bytes, next_idx, "sts/GoldMod", "onCampfireUpdate", "(Lcom/megacrit/cardcrawl/rooms/CampfireUI;)V"
    )

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)
    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    p_init = p_upd = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name, m_desc = cp[name_idx][2], cp[desc_idx][2]
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = bytearray(cls_bytes[off + 6:off + 6 + alen])
            off += 6 + alen
            if aname == "Code" and m_name == "<init>" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = adata[8:8 + code_len]
                pat = struct.pack(">BBH", 0x03, 0xB3, f_hidden)  # iconst_0; putstatic hidden (4 bytes)
                idx = code.find(pat)
                assert idx != -1, "Could not find `hidden = false` in CampfireUI.<init>"
                adata[8 + idx:8 + idx + 4] = struct.pack(">BHB", 0xB8, m_init, 0x00)
                p_init = True
                body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)
            elif aname == "Code" and m_name == "update" and m_desc == "()V":
                suffix = struct.pack(">BBHB", 0x2A, 0xB8, m_upd, 0xB1)
                new_code_attr = _append_before_final_return(bytes(adata), cp, suffix, min_stack=1)
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                p_upd = True
            else:
                body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)

    assert p_init and p_upd, "Failed to patch CampfireUI"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_campfire_effect_class(cls_bytes):
    """Hook CampfireSleepEffect.<init>() (`onCampfireSleepStart`) and update() (`onCampfireComplete`)."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    for e in cp:
        if e and e[0] == 1 and e[2] == "onCampfireSleepStart":
            return None

    m_room = _find_cp_ref(cp, 10, "com/megacrit/cardcrawl/dungeons/AbstractDungeon", "getCurrRoom", "()Lcom/megacrit/cardcrawl/rooms/AbstractRoom;")
    f_comp = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase", "COMPLETE", "Lcom/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase;")
    f_phase = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/rooms/AbstractRoom", "phase", "Lcom/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase;")
    m_cut = _find_cp_ref(cp, 10, "com/megacrit/cardcrawl/rooms/RestRoom", "cutFireSound", "()V")
    c_rest = None
    for idx in range(1, len(cp)):
        e = cp[idx]
        if e and e[0] == 7 and cp[struct.unpack_from(">H", e[1], 1)[0]][2] == "com/megacrit/cardcrawl/rooms/RestRoom":
            c_rest = idx
            break
    assert all(x is not None for x in (m_room, f_comp, f_phase, m_cut, c_rest))

    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_start_sfx, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "onCampfireSleepStart", "()V")
    m_done, next_idx = _append_methodref(new_cp_bytes, next_idx, "sts/GoldMod", "onCampfireComplete", "()V")

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)
    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    p_ctor = p_upd = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name, m_desc = cp[name_idx][2], cp[desc_idx][2]
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = bytearray(cls_bytes[off + 6:off + 6 + alen])
            off += 6 + alen
            if aname == "Code" and m_name == "<init>" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = bytes(adata[8:8 + code_len])
                pat_cut = struct.pack(">BHBHBH", 0xB8, m_room, 0xC0, c_rest, 0xB6, m_cut)  # 9 bytes
                idx_cut = code.find(pat_cut)
                assert idx_cut != -1, "Could not find cutFireSound in CampfireSleepEffect.<init>"
                adata[8 + idx_cut:8 + idx_cut + 9] = struct.pack(">BH", 0xB8, m_start_sfx) + bytes(6)
                p_ctor = True
            elif aname == "Code" and m_name == "update" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = adata[8:8 + code_len]
                pat = struct.pack(">BHBHBH", 0xB8, m_room, 0xB2, f_comp, 0xB5, f_phase)  # 9 bytes
                idx = code.find(pat)
                assert idx != -1, "Could not find `getCurrRoom().phase = COMPLETE` in CampfireSleepEffect.update"
                adata[8 + idx:8 + idx + 9] = struct.pack(">BHBBBBBB", 0xB8, m_done, 0, 0, 0, 0, 0, 0)
                p_upd = True
            body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)

    assert p_ctor and p_upd, "Failed to patch CampfireSleepEffect"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_campfire_smith_effect_class(cls_bytes):
    """Hook CampfireSmithEffect.update() per-instance upgrade & completion (prevents cancel-then-quick-click race & early cutFireSound)."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    for e in cp:
        if e and e[0] == 1 and e[2] == "onCampfireSmithComplete":
            return None

    m_room = _find_cp_ref(cp, 10, "com/megacrit/cardcrawl/dungeons/AbstractDungeon", "getCurrRoom", "()Lcom/megacrit/cardcrawl/rooms/AbstractRoom;")
    f_comp = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase", "COMPLETE", "Lcom/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase;")
    f_phase = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/rooms/AbstractRoom", "phase", "Lcom/megacrit/cardcrawl/rooms/AbstractRoom$RoomPhase;")
    m_fade = _find_cp_ref(cp, 10, "com/megacrit/cardcrawl/rooms/RestRoom", "fadeIn", "()V")
    m_cut = _find_cp_ref(cp, 10, "com/megacrit/cardcrawl/rooms/RestRoom", "cutFireSound", "()V")
    c_rest = None
    for idx in range(1, len(cp)):
        e = cp[idx]
        if e and e[0] == 7 and cp[struct.unpack_from(">H", e[1], 1)[0]][2] == "com/megacrit/cardcrawl/rooms/RestRoom":
            c_rest = idx
            break
    assert all(x is not None for x in (m_room, f_comp, f_phase, m_fade, m_cut, c_rest))

    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_upg, next_idx = _append_methodref(
        new_cp_bytes, cp_count, "sts/GoldMod", "onCampfireSmithUpgraded", "(Lcom/megacrit/cardcrawl/vfx/campfire/CampfireSmithEffect;)V"
    )
    m_done, next_idx = _append_methodref(
        new_cp_bytes, next_idx, "sts/GoldMod", "onCampfireSmithComplete", "(Lcom/megacrit/cardcrawl/vfx/campfire/CampfireSmithEffect;)V"
    )

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)
    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    patched = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name, m_desc = cp[name_idx][2], cp[desc_idx][2]
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = bytearray(cls_bytes[off + 6:off + 6 + alen])
            off += 6 + alen
            if aname == "Code" and m_name == "update" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = bytes(adata[8:8 + code_len])
                pat_fade = struct.pack(">BHBHBH", 0xB8, m_room, 0xC0, c_rest, 0xB6, m_fade)  # 9 bytes
                pat_done = struct.pack(">BHBHBHBHBHBH", 0xB8, m_room, 0xB2, f_comp, 0xB5, f_phase, 0xB8, m_room, 0xC0, c_rest, 0xB6, m_cut)  # 18 bytes
                idx_fade = code.find(pat_fade)
                idx_done = code.find(pat_done)
                assert idx_fade != -1 and idx_done != -1, "Could not find fadeIn/complete blocks in CampfireSmithEffect.update"
                adata[8 + idx_fade:8 + idx_fade + 9] = struct.pack(">BBH", 0x2A, 0xB8, m_upg) + bytes(5)
                adata[8 + idx_done:8 + idx_done + 18] = struct.pack(">BBH", 0x2A, 0xB8, m_done) + bytes(14)
                patched = True
            body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)

    assert patched, "Failed to patch CampfireSmithEffect.update"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_tip_tracker_class(cls_bytes):
    """Append `GoldMod.onTipTrackerRefresh()` right before the final `return` of TipTracker.refresh()V and reset()V."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    for e in cp:
        if e and e[0] == 1 and e[2] == "onTipTrackerRefresh":
            return None

    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_ref, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "onTipTrackerRefresh", "()V")

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)
    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    p_ref = p_rst = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name, m_desc = cp[name_idx][2], cp[desc_idx][2]
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = cls_bytes[off + 6:off + 6 + alen]
            off += 6 + alen
            if aname == "Code" and m_name in ("refresh", "reset") and m_desc == "()V":
                suffix = struct.pack(">BHB", 0xB8, m_ref, 0xB1)
                new_code_attr = _append_before_final_return(adata, cp, suffix)
                body.extend(struct.pack(">HI", aname_idx, len(new_code_attr)) + new_code_attr)
                if m_name == "refresh":
                    p_ref = True
                else:
                    p_rst = True
            else:
                body.extend(struct.pack(">HI", aname_idx, alen) + adata)

    assert p_ref and p_rst, "Failed to patch TipTracker.refresh/reset"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def patch_top_panel_class(cls_bytes):
    """Patch TopPanel.setPlayerName()V so floorX shifts right when starting_potion_slots > 3."""
    magic, minor, major, cp_count = struct.unpack_from(">IHHH", cls_bytes, 0)
    assert magic == 0xCAFEBABE
    cp, off = parse_cp(cls_bytes, 10, cp_count)
    for e in cp:
        if e and e[0] == 1 and e[2] == "computeFloorX":
            return None

    f_potion = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/ui/panels/TopPanel", "potionX", "F")
    f_floor = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/ui/panels/TopPanel", "floorX", "F")
    f_scale = _find_cp_ref(cp, 9, "com/megacrit/cardcrawl/core/Settings", "scale", "F")
    c_310 = None
    f310_bytes = struct.pack(">f", 310.0)
    for idx in range(1, len(cp)):
        e = cp[idx]
        if e and e[0] == 4 and e[1][1:5] == f310_bytes:
            c_310 = idx
            break
    assert all(x is not None for x in (f_potion, f_floor, f_scale, c_310)), "Missing TopPanel floorX CP entries"

    new_cp_bytes = bytearray(cls_bytes[10:off])
    m_floor, next_idx = _append_methodref(new_cp_bytes, cp_count, "sts/GoldMod", "computeFloorX", "(F)F")

    body = bytearray()
    hdr_fields, off = _skip_header_and_fields(cls_bytes, off)
    body.extend(hdr_fields)
    methods_count = struct.unpack_from(">H", cls_bytes, off)[0]
    body.extend(cls_bytes[off:off + 2])
    off += 2
    patched = False

    for _ in range(methods_count):
        m_start = off
        acc, name_idx, desc_idx, attr_count = struct.unpack_from(">HHHH", cls_bytes, off)
        m_name, m_desc = cp[name_idx][2], cp[desc_idx][2]
        off += 8
        body.extend(cls_bytes[m_start:off])
        for _ in range(attr_count):
            aname_idx, alen = struct.unpack_from(">HI", cls_bytes, off)
            aname = cp[aname_idx][2]
            adata = bytearray(cls_bytes[off + 6:off + 6 + alen])
            off += 6 + alen
            if aname == "Code" and m_name == "setPlayerName" and m_desc == "()V":
                code_len = struct.unpack_from(">I", adata, 4)[0]
                code = bytes(adata[8:8 + code_len])
                if c_310 <= 255:
                    pat = struct.pack(">BHBBBHBBBH", 0xB2, f_potion, 0x12, c_310, 0xB2, f_scale, 0x6A, 0x62, 0xB3, f_floor)
                    repl_mid = struct.pack(">BHBBBB", 0xB8, m_floor, 0, 0, 0, 0)
                    mid_len = 7
                else:
                    pat = struct.pack(">BHBHBHBBBH", 0xB2, f_potion, 0x13, c_310, 0xB2, f_scale, 0x6A, 0x62, 0xB3, f_floor)
                    repl_mid = struct.pack(">BHBBBBB", 0xB8, m_floor, 0, 0, 0, 0, 0)
                    mid_len = 8
                idx = code.find(pat)
                assert idx != -1, "Could not find `floorX = potionX + 310.0F * Settings.scale` in TopPanel.setPlayerName"
                adata[8 + idx + 3:8 + idx + 3 + mid_len] = repl_mid
                patched = True
            body.extend(struct.pack(">HI", aname_idx, len(adata)) + adata)

    assert patched, "Failed to patch TopPanel.setPlayerName()V"
    body.extend(cls_bytes[off:])
    return struct.pack(">IHHH", magic, minor, major, next_idx) + bytes(new_cp_bytes) + bytes(body)


def main():
    args = sys.argv[1:]
    restore = False
    if args and args[0] == "--restore":
        restore = True
        args = args[1:]
    if len(args) != 1:
        print("Usage: python patch_sts_jar.py [--restore] <path_to_desktop-1.0.jar>")
        sys.exit(1)

    jar_path = args[0]
    bak_path = jar_path + ".bak"

    if restore:
        if not os.path.exists(bak_path):
            print(f"Backup not found: {bak_path}")
            sys.exit(1)
        shutil.copy2(bak_path, jar_path)
        print(f"Restored {jar_path} from {bak_path}")
        return

    overrides = {}
    with zipfile.ZipFile(jar_path, "r") as zin:
        specific = [
            (PLAYER_CLASS, patch_abstract_player_class),
            (LAUNCHER_CLASS, patch_desktop_launcher_class),
            (GAME_CLASS, patch_card_crawl_game_class),
            (INPUT_CLASS, patch_input_helper_class),
            (SHOP_CLASS, patch_shop_screen_class),
            (CAMPFIRE_UI_CLASS, patch_campfire_ui_class),
            (CAMPFIRE_SLEEP_CLASS, patch_campfire_effect_class),
            (CAMPFIRE_SMITH_CLASS, patch_campfire_smith_effect_class),
            (TIP_TRACKER_CLASS, patch_tip_tracker_class),
            (TOP_PANEL_CLASS, patch_top_panel_class),
        ]
        for cname, fn in specific:
            res = fn(zin.read(cname))
            if res is not None:
                overrides[cname] = res

        for name in zin.namelist():
            if name.startswith("com/megacrit/cardcrawl/") and name.endswith(".class"):
                base_bytes = overrides[name] if name in overrides else zin.read(name)
                cur_patched = patch_cursor_position_calls(base_bytes)
                if cur_patched is not None:
                    overrides[name] = cur_patched

    if not overrides:
        print("All patches already applied! Updating sts/GoldMod.class only.")

    if not os.path.exists(bak_path):
        shutil.copy2(jar_path, bak_path)
        print(f"Created backup: {bak_path}")

    tmp_path = jar_path + ".tmp"
    with zipfile.ZipFile(jar_path, "r") as zin, zipfile.ZipFile(tmp_path, "w") as zout:
        for item in zin.infolist():
            if item.filename in overrides:
                zout.writestr(item, overrides[item.filename])
            elif item.filename == HELPER_CLASS:
                continue
            else:
                zout.writestr(item, zin.read(item.filename))
        zout.writestr(HELPER_CLASS, HELPER_BYTES, compress_type=zipfile.ZIP_DEFLATED)

    os.replace(tmp_path, jar_path)
    print(f"Successfully patched {jar_path} ({len(overrides)} class(es) + {HELPER_CLASS})!")
    print("Put sts_cheat.ini next to the jar to configure gold_multiplier, starting_potion_slots, and cards_per_turn.")


if __name__ == "__main__":
    main()
