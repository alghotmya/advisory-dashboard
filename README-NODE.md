# Node.js in this project

Node.js is installed **in this folder** at `node/`. You don’t need a system-wide Node install.

## Run the Advisory Dashboard

**Option 1 – one command**

In Terminal, from this folder (`SOR`), run:

```bash
./run-dev.sh
```

If you get "Permission denied", run once:

```bash
chmod +x run-dev.sh
./run-dev.sh
```

**Option 2 – use Node in this terminal, then run anything**

```bash
source use-node.sh
cd D
npm run dev
```

Then open the URL shown (e.g. http://localhost:5173) in your browser.

## Check Node is working

```bash
source use-node.sh
node --version
npm --version
```

You should see version numbers (e.g. v22.11.0 and 10.9.0).
