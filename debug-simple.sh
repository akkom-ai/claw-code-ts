#!/bin/bash

# Simplest possible debug test

export CLAUDE_CODE_USE_OLLAMA=true
export ANTHROPIC_API_KEY="dummy"
export OLLAMA_MODEL=qwen2.5-coder:7b
export OLLAMA_BASE_URL=http://localhost:11434

echo "Environment:"
echo "  CLAUDE_CODE_USE_OLLAMA=$CLAUDE_CODE_USE_OLLAMA"
echo ""

echo "Running CLI and capturing ALL stderr output..."
echo "================================================"
echo ""

# Capture both stdout and stderr
bun run start -- -p "hi" 2>&1

# One-shot mode
bun run start -- -p "write a hello world function in typscript" 2>&1

# Interactive mode (NEW - now works!)
# bun run start