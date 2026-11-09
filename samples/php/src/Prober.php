<?php

declare(strict_types=1);

namespace Linkcheck;

/** Anything that can check links, several at once. */
interface Prober
{
    /**
     * @param list<string> $urls
     * @return list<Response> in the same order
     */
    public function probeAll(array $urls): array;
}
