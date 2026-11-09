<?php

declare(strict_types=1);

namespace Linkcheck;

use Stringable;

/** The outcome for one URL; no code when nothing answered. */
final readonly class Response implements Stringable
{
    public function __construct(
        public string $url,
        public ?int $code,
        public LinkStatus $status,
    ) {}

    public function failed(): bool
    {
        return in_array($this->status, [LinkStatus::Broken, LinkStatus::Error], true);
    }

    #[\Override]
    public function __toString(): string
    {
        return sprintf('%s %s', $this->code ?? '---', $this->url);
    }
}
