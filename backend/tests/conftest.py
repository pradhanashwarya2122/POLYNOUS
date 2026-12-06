import os
import sys
from pathlib import Path

# Isolated, deterministic environment for every test run.
os.environ.setdefault("DATABASE_URL", "sqlite:///./test_polynous.db")
os.environ.setdefault("JWT_SECRET", "test-secret-" + "x" * 40)
os.environ.pop("ENVIRONMENT", None)

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
