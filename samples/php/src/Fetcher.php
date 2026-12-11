<?php

declare(strict_types=1);

namespace Linkcheck;

use CurlHandle;
use CurlMultiHandle;

/** Checks links with HEAD requests, at most $limit at a time. */
final class Fetcher implements Prober
{
    public const int TIMEOUT = 10;

    public function __construct(private readonly int $limit) {}

    #[\Override]
    public function probeAll(array $urls): array
    {
        $multi = curl_multi_init();
        $responses = [];

        foreach (array_chunk($urls, $this->limit, preserve_keys: true) as $batch) {
            $handles = array_map(fn(string $url) => $this->start($multi, $url), $batch);

            do {
                curl_multi_exec($multi, $running);
                curl_multi_select($multi);
            } while ($running > 0);

            foreach ($handles as $index => $handle) {
                $responses[$index] = $this->finish($multi, $handle, $batch[$index]);
            }
        }

        curl_multi_close($multi);
        ksort($responses);

        return array_values($responses);
    }

    private function start(CurlMultiHandle $multi, string $url): CurlHandle
    {
        $handle = curl_init($url);
        curl_setopt_array($handle, [
            CURLOPT_NOBODY => true,
            CURLOPT_TIMEOUT => self::TIMEOUT,
            CURLOPT_RETURNTRANSFER => true,
        ]);
        curl_multi_add_handle($multi, $handle);

        return $handle;
    }

    private function finish(CurlMultiHandle $multi, CurlHandle $handle, string $url): Response
    {
        $code = curl_getinfo($handle, CURLINFO_RESPONSE_CODE);
        curl_multi_remove_handle($multi, $handle);

        return $code > 0
            ? new Response($url, $code, LinkStatus::classify($code))
            : new Response($url, null, LinkStatus::Error);
    }
}
