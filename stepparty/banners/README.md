# StepParty Gacha Banner Archive

Every monthly/themed Gacha banner is archived in its own self-contained folder so you can switch or restore **any** banner live in Firestore with **zero APK rebuild**:

```
stepparty/banners/
  <banner-id>/
    season.json   # Complete Firestore manifest (with raw.githubusercontent.com sprite + souvenirPostcardUrl URLs)
    raw/          # Original sprite sheets
    sprites/      # Sliced 256x256 transparent right-facing PNG frames (*_1.png, *_2.png)
    postcards/    # 720x480 illustrated 3:2 per-pet 5♥ souvenir postcards (pc_<skin_id>.webp)
  starters/
    postcards/    # 720x480 illustrated 3:2 souvenir postcards for the 8 starter pets
```

## Available Banners
| Banner Folder | Theme | Skins | Souvenir Postcards | Status |
|---|---|---|---|---|
| `2026-12-santa-fluffy/` | 🎅 Santa & Fluffy Party (8 Santa + 8 Chiikawa-style critters) | 16 | 16 | Archived (ready to restore anytime) |
| `2026-12-corner-pals/` | 🍡 Cozy Corner Pals (12 Sumikko-style pastel critters) | 12 | 12 | Archived (ready to restore anytime) |
| `2026-12-pusheen-cats/` | 🐱 Chubby Tabby Party (12 Pusheen-style chubby cats) | 12 | 12 | Active (`2026-12`) |
| `2027-01-deepspace-pals/` | 🌌 Love & Deepspace Chibi (12 Q-version chibi leads) | 12 | 12 | Early Access (`kappa2`) |
| `2027-01-starlight-fluff/` | ✨ Starlight Fluff Party (12 kemonomimi & pet-buddy chibis with original names) | 12 | 12 | Early Access (`cato`) |
| `2027-01-onsen-shrine/` | ⛩️ Hatsumode & Winter Onsen (12 Japanese New Year shrine & hot-spring pets) | 12 | 12 | Ready for `2027-01` |
| `starters/` | 🐾 Starter Pets (8 always-unlocked starters) | 8 | 8 | Always active |

## Switch or Restore a Banner Live (No APK Update Needed!)
```bash
# Switch active 2026-12 banner to Corner Pals:
python3 stepparty/tools/publish_gacha_season.py stepparty/banners/2026-12-corner-pals/season.json

# Restore Santa & Fluffy Party anytime:
python3 stepparty/tools/publish_gacha_season.py stepparty/banners/2026-12-santa-fluffy/season.json
```

## Promotional Ticket Cost Overrides
- **Global (all users):** edit `stepsPerDraw` in `season.json` and run `publish_gacha_season.py`.
- **Per-user promo:** run `python3 stepparty/tools/set_user_promo.py --name <displayName> --steps-per-draw 5000` (or `--clear` to revert to the global season cost).
