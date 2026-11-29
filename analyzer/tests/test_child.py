"""El proceso hijo del analizador: se comparte entre canciones seguidas, se recicla
y, sin trabajos, se cierra para devolver su memoria. Con procesos de verdad (sin
PyTorch: tests/fake_child.py) y sin base de datos."""

from __future__ import annotations

import os
import time
from pathlib import Path

import pytest

from daino_analyzer.worker import AnalysisFailed, ChildAnalyzer, InProcessAnalyzer, Worker, WorkerConfig
from tests.fake_child import child_main


@pytest.fixture()
def child():
    analyzers = []

    def make(max_tasks: int = 20) -> ChildAnalyzer:
        a = ChildAnalyzer(max_tasks, target=child_main)
        analyzers.append(a)
        return a

    yield make
    for a in analyzers:
        a.close()


def run(analyzer, name="ok"):
    return analyzer.run(Path(name), on_progress=lambda *_: None, should_continue=lambda: True, timeout_sec=20)


def test_canciones_seguidas_comparten_el_hijo(child):
    a = child()
    first = run(a)["pid"]
    assert first != os.getpid()
    assert run(a)["pid"] == first


def test_se_cierra_tras_el_plazo_sin_trabajos_y_no_antes(child):
    a = child()
    pid = run(a)["pid"]
    assert a.release_if_idle(30) is False and a.alive, "acaba de trabajar"
    time.sleep(0.25)
    assert a.release_if_idle(0.2) is True
    assert not a.alive
    with pytest.raises(ProcessLookupError):
        os.kill(pid, 0)   # ni vivo ni zombi: su memoria ha vuelto al sistema
    assert a.release_if_idle(0.2) is False, "ya estaba cerrado"


def test_el_siguiente_trabajo_lo_vuelve_a_arrancar(child):
    a = child()
    first = run(a)["pid"]
    assert a.release_if_idle(0)
    assert run(a)["pid"] != first


def test_negativo_es_nunca_y_sin_hijo_no_hay_nada_que_cerrar(child):
    a = child()
    assert a.release_if_idle(0) is False
    run(a)
    time.sleep(0.05)
    assert a.release_if_idle(-1) is False and a.alive


def test_se_recicla_tras_max_tasks_tambien_si_fallan(child):
    a = child(max_tasks=2)
    run(a)
    assert a.alive
    with pytest.raises(AnalysisFailed):
        run(a, "falla")
    assert not a.alive


def test_un_hijo_que_muere_se_recoge_y_el_siguiente_trabajo_sigue(child):
    a = child()
    with pytest.raises(AnalysisFailed) as exc:
        run(a, "muere")
    assert exc.value.code == "analyzer_crashed"
    assert not a.alive
    assert "pid" in run(a)


def test_no_se_quedan_tuberias_abiertas(child):
    a = child()
    run(a)
    a.release_if_idle(0)
    before = len(os.listdir("/proc/self/fd"))
    for _ in range(5):
        run(a)
        a.release_if_idle(0)
    assert len(os.listdir("/proc/self/fd")) <= before


class SpyAnalyzer:
    def __init__(self):
        self.asked = []

    def release_if_idle(self, idle_seconds):
        self.asked.append(idle_seconds)
        return True

    def close(self):
        pass


@pytest.mark.parametrize("idle, worked, asks", [
    (60.0, False, True),    # cola vacía: se pregunta (el plazo lo mira el hijo)
    (60.0, True, False),    # acaba de trabajar y puede haber otra detrás
    (0.0, True, True),      # 0: tras cada canción
    (0.0, False, True),
])
def test_cuando_pregunta_el_worker(idle, worked, asks):
    spy = SpyAnalyzer()
    logs = []
    config = WorkerConfig(worker_id="t", child_idle_seconds=idle)
    w = Worker(lambda: None, config, analyzer=spy, log=lambda event, **_: logs.append(event))
    w.release_child(worked)
    assert spy.asked == ([idle] if asks else [])
    assert logs == (["child_released"] if asks else [])


def test_con_la_bd_caida_tambien_se_libera(monkeypatch):
    monkeypatch.setattr("daino_analyzer.worker.signal.signal", lambda *_: None)
    spy = SpyAnalyzer()
    w = Worker(lambda: None, WorkerConfig(worker_id="t", poll_seconds=0.001), analyzer=spy, log=lambda *_a, **_k: None)

    def boom():
        w.stopping = len(spy.asked) >= 2
        raise RuntimeError("BD caída")

    w.run_once = boom
    assert w.run_forever() == 0
    assert len(spy.asked) >= 2


def test_variables_de_entorno(monkeypatch):
    monkeypatch.delenv("ANALYZER_CHILD_IDLE_SECONDS", raising=False)
    monkeypatch.delenv("ANALYZER_MAX_TASKS_PER_CHILD", raising=False)
    config = WorkerConfig.from_env()
    assert (config.child_idle_seconds, config.max_tasks_per_child) == (60.0, 20)
    monkeypatch.setenv("ANALYZER_CHILD_IDLE_SECONDS", "0")
    monkeypatch.setenv("ANALYZER_MAX_TASKS_PER_CHILD", "3")
    config = WorkerConfig.from_env()
    assert (config.child_idle_seconds, config.max_tasks_per_child) == (0.0, 3)


def test_en_el_mismo_proceso_no_hay_nada_que_liberar():
    assert InProcessAnalyzer().release_if_idle(0) is False
