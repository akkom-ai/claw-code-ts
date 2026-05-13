# Ollama Setup Guide

This guide explains how to use Claude Code with Ollama for running local AI models.

## What is Ollama?

[Ollama](https://ollama.ai) is a tool for running large language models locally on your machine. It provides an easy way to download and run models like Llama, CodeLlama, Qwen, and more without needing cloud API access.

## Prerequisites

1. **Install Ollama**
   ```bash
   # macOS and Linux
   curl -fsSL https://ollama.ai/install.sh | sh
   
   # Or download from https://ollama.ai/download
   ```

2. **Start the Ollama service**
   ```bash
   ollama serve
   ```
   
   This starts the Ollama API server on `http://localhost:11434` by default.

## Quick Start

### 1. Pull a Model

Choose a model based on your needs:

```bash
# For coding tasks (recommended - default)
ollama pull qwen2.5-coder:14b       # 14B parameters, excellent for code

# Alternatives
ollama pull qwen2.5-coder:32b       # 32B parameters, more powerful but slower
ollama pull codellama:latest        # Meta's CodeLlama, 34B parameters
ollama pull deepseek-coder:latest   # Strong code understanding
ollama pull llama3.2:latest         # Smaller/faster, 3B parameters
```

### 2. Configure Environment

Create a `.env` file in the project root or export these variables:

```bash
# Required: Enable Ollama provider
export CLAUDE_CODE_USE_OLLAMA=true

# Required: Specify the model
export OLLAMA_MODEL=qwen2.5-coder:14b

# Optional: Custom Ollama server URL (defaults to http://localhost:11434)
export OLLAMA_BASE_URL=http://localhost:11434
```

### 3. Run Claude Code

```bash
bun run start

# Or with a direct prompt
bun run start -- -p "Write a hello world function"
```

## Configuration Details

### Environment Variables

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `CLAUDE_CODE_USE_OLLAMA` | Yes | - | Set to `true` to enable Ollama provider |
| `OLLAMA_MODEL` | Yes | `qwen2.5-coder:14b` | The Ollama model to use |
| `OLLAMA_BASE_URL` | No | `http://localhost:11434` | Ollama server URL |

### Model Mapping

The Ollama adapter automatically maps Claude model names to Ollama models:

| Claude Model | Default Ollama Model |
|--------------|---------------------|
| claude-*-sonnet | `qwen2.5-coder:14b` |
| claude-*-opus | `qwen2.5-coder:14b` |
| claude-*-haiku | `qwen2.5-coder:14b` |

You can override this by setting the `OLLAMA_MODEL` environment variable.

## Recommended Models for Coding

### Best Overall: Qwen2.5-Coder (14B - Default)
```bash
ollama pull qwen2.5-coder:14b
export OLLAMA_MODEL=qwen2.5-coder:14b
```
- **Size**: 14B parameters
- **Best for**: Code generation, bug fixing, refactoring
- **RAM required**: ~10GB
- **Note**: Default choice - great balance of quality and speed

### More Powerful: Qwen2.5-Coder (32B)
```bash
ollama pull qwen2.5-coder:32b
export OLLAMA_MODEL=qwen2.5-coder:32b
```
- **Size**: 32B parameters
- **Best for**: Complex code generation, architectural decisions
- **RAM required**: ~20GB

### Fast and Efficient: Llama 3.2
```bash
ollama pull llama3.2:latest
export OLLAMA_MODEL=llama3.2:latest
```
- **Size**: 3B parameters
- **Best for**: Quick responses, simple tasks
- **RAM required**: ~4GB

### Specialized: DeepSeek Coder
```bash
ollama pull deepseek-coder:latest
export OLLAMA_MODEL=deepseek-coder:latest
```
- **Size**: 33B parameters
- **Best for**: Code understanding, documentation
- **RAM required**: ~20GB

### Classic: CodeLlama
```bash
ollama pull codellama:latest
export OLLAMA_MODEL=codellama:latest
```
- **Size**: 34B parameters
- **Best for**: Code completion, generation
- **RAM required**: ~20GB

## Troubleshooting

### Ollama Server Not Running

**Error**: `Ollama API error: Failed to fetch`

**Solution**: Make sure Ollama is running:
```bash
ollama serve
```

### Model Not Found

**Error**: `Ollama API error: 404`

**Solution**: Pull the model first:
```bash
ollama pull qwen2.5-coder:14b
```

### Out of Memory

**Error**: Process crashes or system freezes

**Solution**: 
- Use a smaller model like `llama3.2:latest`
- Close other applications
- Consider using quantized models (e.g., `qwen2.5-coder:7b`)

### Slow Responses

**Cause**: Large models require significant computation

**Solutions**:
- Use a smaller model
- Enable GPU acceleration (Ollama does this automatically if available)
- Reduce max_tokens in responses

## Limitations

When using Ollama with Claude Code, be aware of:

1. **Performance**: Local models are slower than cloud APIs
2. **Quality**: Local models won't match Claude's capabilities
3. **Features**: Some advanced features may not work as expected:
   - Tool use may be less reliable
   - Thinking/reasoning tokens are not natively supported
   - Context windows may be smaller

4. **Token Counts**: Ollama doesn't provide accurate token usage statistics

## Advanced Configuration

### Custom Ollama Server

If running Ollama on a different machine:

```bash
export OLLAMA_BASE_URL=http://192.168.1.100:11434
export CLAUDE_CODE_USE_OLLAMA=true
export OLLAMA_MODEL=qwen2.5-coder:14b
```

### Model Parameters

The adapter currently supports:
- `temperature`: Controls randomness
- `max_tokens`: Maximum output length

These are passed through from the main Claude Code configuration.

### Using Docker

Run Ollama in Docker:

```bash
docker run -d -v ollama:/root/.ollama -p 11434:11434 --name ollama ollama/ollama

# Pull a model
docker exec -it ollama ollama pull qwen2.5-coder:14b

# Configure Claude Code
export OLLAMA_BASE_URL=http://localhost:11434
export CLAUDE_CODE_USE_OLLAMA=true
export OLLAMA_MODEL=qwen2.5-coder:14b
```

## Example Session

```bash
# Terminal 1: Start Ollama
$ ollama serve

# Terminal 2: Pull model and run Claude Code
$ ollama pull qwen2.5-coder:14b
$ export CLAUDE_CODE_USE_OLLAMA=true
$ export OLLAMA_MODEL=qwen2.5-coder:14b
$ bun run start

# Now you can interact with the local model
> Write a function to calculate fibonacci numbers

# The model will respond using your local Ollama server
```

## Comparison: Ollama vs Anthropic API

| Feature | Ollama | Anthropic API |
|---------|---------|---------------|
| **Cost** | Free (hardware cost) | Pay per token |
| **Privacy** | 100% local | Data sent to Anthropic |
| **Speed** | Depends on hardware | Fast (cloud infrastructure) |
| **Quality** | Good (varies by model) | Excellent (state-of-the-art) |
| **Setup** | Requires installation | API key only |
| **Hardware** | 8-32GB RAM recommended | None |

## Resources

- [Ollama Website](https://ollama.ai)
- [Ollama GitHub](https://github.com/ollama/ollama)
- [Available Models](https://ollama.ai/library)
- [Ollama Documentation](https://github.com/ollama/ollama/blob/main/docs/README.md)
