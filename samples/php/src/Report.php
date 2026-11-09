<?php

declare(strict_types=1);

namespace Linkcheck;

/** What a check found. */
final class Report
{
    public int $checked = 0;

    /** @var list<Response> */
    public array $broken = [];

    public function add(Response $response): void
    {
        $this->checked++;
        if ($response->failed()) {
            $this->broken[] = $response;
        }
    }
}
