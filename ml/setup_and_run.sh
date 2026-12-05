#!/usr/bin/env bash
# Marquee — one-shot ML environment setup + pipeline run
set -euo pipefail
cd /home/dhushyanth-b/marquee

echo "[setup] bootstrapping pip into isolated venv …"
curl -sSLo /tmp/opencode/get-pip.py https://bootstrap.pypa.io/get-pip.py
python3 -m venv --without-pip .venv
.venv/bin/python /tmp/opencode/get-pip.py -q
.venv/bin/pip install -q -r ml/requirements.txt
.venv/bin/python -c "import numpy, pandas, scipy, sklearn; print('[setup] venv ready — numpy', numpy.__version__, '| sklearn', sklearn.__version__)"

echo "[run] pipeline starting …"
.venv/bin/python ml/pipeline.py
