"""Export FastAPI OpenAPI schema to repository root openapi.json."""

from __future__ import annotations

import json
from pathlib import Path

from app.main import create_app


def main() -> None:
    app = create_app()
    schema = app.openapi()
    root_dir = Path(__file__).resolve().parents[2]
    target = root_dir / "openapi.json"
    target.write_text(json.dumps(schema, indent=2) + "\n", encoding="utf-8")
    print(f"Exported OpenAPI schema to {target}")


if __name__ == "__main__":
    main()
