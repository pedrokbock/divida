# ADR 0001: sem backend na v1

Data: 16/12/2026 · Status: aceito

## Contexto

O app é pessoal e roda num celular só. Um servidor traria hora confiável e detecção de ausência, mas também custo, hospedagem e manutenção antes de existir qualquer funcionalidade.

## Decisão

A v1 roda inteira no aparelho: SQLite local, regra de dívida em TypeScript e bloqueio num módulo Kotlin. O app fala com uma interface `SyncPort` (3 métodos); a única implementação na v1 é `NoopSync`, que usa a hora do aparelho e guarda os eventos só no log local.

## Consequências

- Mudar a hora do aparelho e desinstalar o app burlam o bloqueio. A resposta é detectar e registrar, não impedir.
- Um backend futuro entra como outra implementação de `SyncPort`, sem mexer no resto do app.
