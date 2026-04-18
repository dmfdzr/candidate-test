'use strict';

/**
 * Plot result from the beam analysis calculation into a graph
 */
class AnalysisPlotter {
    constructor(container) {
        this.container = container;
        this.chart = null;
    }

    /**
     * Plot equation.
     *
     * @param {Object} data The equation data {beam: Beam, load: float, equation: Function}
     */
    plot(data) {
        console.log('Plotting data : ', data);
        
        let numPoints = 100;
        let points = [];
        let parsedL2 = parseFloat(data.beam.secondarySpan);
        let L2 = !isNaN(parsedL2) ? parsedL2 : 0;
        let L1 = data.beam.primarySpan;
        
        // Generate values for primary span
        for (let i = 0; i <= numPoints; i++) {
            let x = (L1 / numPoints) * i;
            if (i === numPoints && L2 > 0) {
                // Ensure a vertical line segment is plotted at support for two span
                points.push(data.equation(x - 1e-6));
            }
            points.push(data.equation(x));
        }

        // Generate values for secondary span
        if (L2 > 0) {
            for (let i = 1; i <= numPoints; i++) {
                let x = L1 + (L2 / numPoints) * i;
                points.push(data.equation(x));
            }
        }

        let datasetData = points.map(p => ({ x: p.x, y: p.y }));

        let ctx = document.getElementById(this.container).getContext('2d');
        
        let chartLabel = '';
        let isFill = false;
        let bgColor = 'rgba(59, 130, 246, 0.2)';

        if (this.container === 'deflection_plot') {
            chartLabel = 'Deflection (mm)';
        } else if (this.container === 'shear_force_plot') {
            chartLabel = 'Shear Force (kN)';
            isFill = 'origin';
        } else if (this.container === 'bending_moment_plot') {
            chartLabel = 'Bending Moment (kNm)';
            isFill = 'origin';
        }

        let existingChart = Chart.getChart(this.container);
        if (existingChart) {
            existingChart.destroy();
        }

        this.chart = new Chart(ctx, {
            type: 'scatter',
            data: {
                datasets: [{
                    label: chartLabel,
                    data: datasetData,
                    borderColor: 'blue',
                    borderWidth: 2,
                    backgroundColor: bgColor,
                    fill: isFill,
                    showLine: true,
                    pointRadius: 0,
                    pointHoverRadius: 4
                }]
            },
            options: {
                responsive: true,
                scales: {
                    x: {
                        type: 'linear',
                        title: { display: true, text: 'Length (m)' }
                    },
                    y: {
                        title: { display: true, text: chartLabel }
                    }
                }
            }
        });
    }
}