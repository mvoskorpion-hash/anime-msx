from pathlib import Path
from PIL import Image, ImageOps

root = Path(__file__).resolve().parent / "web" / "yummy"
target = root / "posters-small"
target.mkdir(exist_ok=True)
for source in (root / "posters").iterdir():
    if source.suffix.lower() not in {".jpg", ".jpeg"}:
        continue
    try:
        with Image.open(source) as image:
            preview = ImageOps.exif_transpose(image).convert("RGB")
            preview.thumbnail((320, 480), Image.Resampling.LANCZOS)
            preview.save(target / source.name, format="JPEG", quality=80)
    except OSError as error:
        print(f"Poster preview unavailable for {source.name}: {error}")
