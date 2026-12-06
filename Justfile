set dotenv-load

default:
    @just --list

run *ARGS:
    bun run dev {{ARGS}}

test *ARGS:
    bun test tests {{ARGS}}

lint *ARGS:
    bun run lint {{ARGS}}

build *ARGS:
    bun run build {{ARGS}}

check:
    bun run check
