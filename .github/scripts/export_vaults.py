"""Run the pinned Wander Mark CLI on the public snapshot only."""
import argparse
import json
import shutil
import subprocess
import tempfile
from pathlib import Path

from travel_export import Travel, public_files


def generate(config, cli):
    root = Path(config['paths']['sourceNotesRoot'])
    output = Path(config['paths']['outputContentRoot']).parent
    item = next(v for v in config['vaults'] if v['exportPath'] == '/Travel')
    source = root / item['sourcePath'].strip('/')
    travel = Travel(source, public_files(source))
    with tempfile.TemporaryDirectory(dir=root, prefix='.travel-export-') as tmp:
        stage = Path(tmp) / 'Travel'
        travel.stage(stage)
        item['sourcePath'] = stage.relative_to(root).as_posix()
        config_path = Path(tmp) / 'config.json'
        config_path.write_text(json.dumps(config))
        subprocess.run(['bun', cli, '--config', config_path], check=True)
    travel.finish(output)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--cli', default=shutil.which('wander-mark'), required=not shutil.which('wander-mark'))
    parser.add_argument('--config', type=Path, default=Path('.obsidian/export/config.json'))
    args = parser.parse_args()
    generate(json.loads(args.config.read_text()), args.cli)
