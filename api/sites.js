export default (req, res) => { res.setHeader('X-Teardown', '6'); res.setHeader('Cache-Control', 'no-store'); res.json([{ id: 'sample', title: 'Uttara Kites (sample)', parts: 39 }]); };
